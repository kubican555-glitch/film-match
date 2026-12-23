import { useCallback, useEffect, useRef, useState } from 'react';
import type { MetaResponse, MovieItem, RoomFilters, RoomState } from '../types';
import { saveSessionToHistory } from '../utils/history';

const STORAGE_KEY = 'filmmatch_session';

function saveSession(code: string, playerId: string) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ code, playerId }));
  } catch {
    // ignore
  }
}

function loadSession(): { code: string; playerId: string } | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function clearSession() {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function useRoom() {
  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [latestMatch, setLatestMatch] = useState<MovieItem | null>(null);
  const seenMatchIds = useRef<Set<number>>(new Set());
  // Client-side swipe history stack for instant Solo mode undo
  const soloHistory = useRef<Array<{ movie: MovieItem; dir: 'like' | 'pass' }>>([]);
  // Tracks locally swiped movie IDs in couple mode so stale polls NEVER jump cards backwards
  const localSwipedIds = useRef<Set<number>>(new Set());
  const pendingMutations = useRef<number>(0);

  const sanitizeServerRoom = useCallback((data: RoomState): RoomState => {
    if (data.solo || localSwipedIds.current.size === 0) return data;
    return {
      ...data,
      remainingMovies: data.remainingMovies.filter((m) => !localSwipedIds.current.has(m.id)),
    };
  }, []);

  useEffect(() => {
    fetch('/api/meta')
      .then((r) => r.json())
      .then((data: MetaResponse) => setMeta(data))
      .catch(() => {});
  }, []);

  // Automatically persist matched sessions to localStorage history
  useEffect(() => {
    if (room && room.matches.length > 0) {
      saveSessionToHistory(room);
    }
  }, [room?.code, room?.matches.length, room?.randomPickId]);

  const syncNewMatchToast = useCallback((nextRoom: RoomState) => {
    if (nextRoom.solo) return;
    for (const m of nextRoom.matches) {
      if (!seenMatchIds.current.has(m.id)) {
        seenMatchIds.current.add(m.id);
        setLatestMatch(m);
      }
    }
  }, []);

  const joinRoom = useCallback(async (code: string, existingPlayerId?: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'join',
          code: code.trim().toUpperCase(),
          playerId: existingPlayerId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Nepodařilo se připojit do místnosti.');
      saveSession(data.code, data.playerId);
      localSwipedIds.current.clear();
      for (const m of data.matches || []) seenMatchIds.current.add(m.id);
      setRoom(data);
      const url = new URL(window.location.href);
      url.searchParams.set('room', data.code);
      window.history.replaceState({}, '', url.toString());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chyba při připojování.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlCode = params.get('room');
    const saved = loadSession();

    if (urlCode) {
      const sameCode = saved && saved.code.toUpperCase() === urlCode.toUpperCase();
      joinRoom(urlCode, sameCode ? saved.playerId : undefined);
    } else if (saved) {
      joinRoom(saved.code, saved.playerId);
    }
  }, [joinRoom]);

  // Poll room state every 1.2s while in a couple room (never overwrites in-flight swipes)
  useEffect(() => {
    if (!room || room.solo) return;
    let active = true;

    const poll = async () => {
      if (pendingMutations.current > 0) return;
      try {
        const res = await fetch(`/api/rooms?code=${room.code}&playerId=${room.playerId}`);
        if (!res.ok) return;
        const data: RoomState = await res.json();
        if (!active || pendingMutations.current > 0) return;
        const safeData = sanitizeServerRoom(data);
        syncNewMatchToast(safeData);
        setRoom(safeData);
      } catch {
        // ignore transient network errors
      }
    };

    const timer = setInterval(poll, 1200);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [room?.code, room?.playerId, room?.solo, syncNewMatchToast, sanitizeServerRoom]);

  const createRoom = useCallback(
    async (
      filters: RoomFilters,
      targetMatches: number,
      solo = false,
      endMode: 'matches' | 'deck' = 'matches',
      deckSize = 20
    ) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/rooms', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'create', filters, targetMatches, solo, endMode, deckSize }),
        });
        const data: RoomState = await res.json();
        if (!res.ok)
          throw new Error((data as unknown as { error?: string }).error || 'Nepodařilo se vytvořit místnost.');
        seenMatchIds.current.clear();
        soloHistory.current = [];
        localSwipedIds.current.clear();
        if (!solo) {
          saveSession(data.code, data.playerId);
          const url = new URL(window.location.href);
          url.searchParams.set('room', data.code);
          window.history.replaceState({}, '', url.toString());
        }
        setRoom(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Chyba při vytváření místnosti.');
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const swipe = useCallback(
    async (movieId: number, direction: 'like' | 'pass') => {
      if (!room) return;

      // Solo mode: instant client-side state + auto-pagination
      if (room.solo) {
        let shouldLoadMore = false;
        let nextPageToLoad = room.page + 1;

        setRoom((prev) => {
          if (!prev) return prev;
          const movie = prev.remainingMovies.find((m) => m.id === movieId);
          if (!movie) return prev;
          soloHistory.current.push({ movie, dir: direction });
          const nextRemaining = prev.remainingMovies.filter((m) => m.id !== movieId);
          const nextMatches =
            direction === 'like' && !prev.matches.some((m) => m.id === movieId)
              ? [...prev.matches, movie]
              : prev.matches;
          const nextSwipedCount = (prev.swipedCount || 0) + 1;

          let nextStatus = prev.status;
          if (prev.status === 'swiping') {
            if (prev.endMode === 'deck' && nextRemaining.length === 0) {
              nextStatus = 'completed';
            } else if (prev.endMode !== 'deck' && nextMatches.length >= prev.targetMatches) {
              nextStatus = 'completed';
            }
          }

          if (prev.endMode !== 'deck' && nextRemaining.length <= 5 && prev.page < prev.totalPages) {
            shouldLoadMore = true;
            nextPageToLoad = prev.page + 1;
          }

          return {
            ...prev,
            remainingMovies: nextRemaining,
            matches: nextMatches,
            swipedCount: nextSwipedCount,
            status: nextStatus,
            canUndo: soloHistory.current.length > 0,
          };
        });

        if (shouldLoadMore) {
          fetch('/api/discover', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ filters: room.filters, page: nextPageToLoad }),
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((data) => {
              if (!data?.items?.length) return;
              setRoom((prev) => {
                if (!prev) return prev;
                const seen = new Set([
                  ...prev.remainingMovies.map((m) => m.id),
                  ...soloHistory.current.map((h) => h.movie.id),
                ]);
                const fresh = data.items.filter((m: MovieItem) => !seen.has(m.id));
                return {
                  ...prev,
                  page: nextPageToLoad,
                  remainingMovies: [...prev.remainingMovies, ...fresh],
                };
              });
            })
            .catch(() => {});
        }
        return;
      }

      // Couple mode: lock movieId locally + optimistic remove + sync with unified /api/rooms
      localSwipedIds.current.add(movieId);
      pendingMutations.current += 1;

      setRoom((prev) =>
        prev
          ? {
              ...prev,
              remainingMovies: prev.remainingMovies.filter((m) => m.id !== movieId),
              swipedCount: (prev.swipedCount || 0) + 1,
              canUndo: true,
            }
          : prev
      );

      try {
        const res = await fetch('/api/rooms', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'swipe',
            code: room.code,
            playerId: room.playerId,
            movieId,
            direction,
          }),
        });
        if (!res.ok) return;
        const data: RoomState = await res.json();
        const safeData = sanitizeServerRoom(data);
        syncNewMatchToast(safeData);
        setRoom(safeData);
      } catch {
        // next poll will reconcile without bringing back locally swiped cards
      } finally {
        pendingMutations.current = Math.max(0, pendingMutations.current - 1);
      }
    },
    [room, syncNewMatchToast, sanitizeServerRoom]
  );

  const undo = useCallback(async () => {
    if (!room) return;

    if (room.solo) {
      const last = soloHistory.current.pop();
      if (!last) return;
      setRoom((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          remainingMovies: [last.movie, ...prev.remainingMovies],
          matches: last.dir === 'like' ? prev.matches.filter((m) => m.id !== last.movie.id) : prev.matches,
          canUndo: soloHistory.current.length > 0,
        };
      });
      return;
    }

    pendingMutations.current += 1;
    try {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'undo', code: room.code, playerId: room.playerId }),
      });
      if (!res.ok) return;
      const data: RoomState = await res.json();
      // Allow the undone top movie back into the deck
      if (data.remainingMovies[0]) {
        localSwipedIds.current.delete(data.remainingMovies[0].id);
      }
      setRoom(sanitizeServerRoom(data));
    } catch {
      // ignore
    } finally {
      pendingMutations.current = Math.max(0, pendingMutations.current - 1);
    }
  }, [room, sanitizeServerRoom]);

  const continueSwiping = useCallback(async () => {
    if (!room) return;

    if (room.solo) {
      setRoom((prev) =>
        prev
          ? {
              ...prev,
              status: 'swiping',
              targetMatches: Math.max(prev.targetMatches + 3, prev.matches.length + 3),
              randomPickId: null,
            }
          : prev
      );
      return;
    }

    const res = await fetch('/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'continue', code: room.code, playerId: room.playerId }),
    });
    if (res.ok) setRoom(await res.json());
  }, [room]);

  const pickRandom = useCallback(async () => {
    if (!room) return;

    if (room.solo) {
      setRoom((prev) => {
        if (!prev || prev.matches.length === 0) return prev;
        const winner = prev.matches[Math.floor(Math.random() * prev.matches.length)];
        return { ...prev, randomPickId: winner.id };
      });
      return;
    }

    const res = await fetch('/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'pick-random', code: room.code, playerId: room.playerId }),
    });
    if (res.ok) setRoom(await res.json());
  }, [room]);

  const leaveRoom = useCallback(() => {
    clearSession();
    seenMatchIds.current.clear();
    soloHistory.current = [];
    setRoom(null);
    setLatestMatch(null);
    setError(null);
    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    window.history.replaceState({}, '', url.toString());
  }, []);

  return {
    meta,
    room,
    loading,
    error,
    latestMatch,
    dismissMatchToast: () => setLatestMatch(null),
    createRoom,
    joinRoom,
    swipe,
    undo,
    continueSwiping,
    pickRandom,
    leaveRoom,
  };
}
