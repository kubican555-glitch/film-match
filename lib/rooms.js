import crypto from 'node:crypto';
import { getRoomData, setRoomData } from './store.js';
import { fetchDiscover } from './tmdb.js';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode() {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += CODE_CHARS[crypto.randomInt(0, CODE_CHARS.length)];
  }
  return code;
}

function generatePlayerId() {
  return crypto.randomBytes(8).toString('hex');
}

function shuffleWithSeed(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function computeMatches(room) {
  const playerIds = Object.keys(room.players);
  const movieMap = new Map(room.movies.map((m) => [m.id, m]));

  if (room.solo) {
    const p1 = playerIds[0];
    const likes = (room.players[p1]?.swipes || [])
      .filter((s) => s.dir === 'like')
      .map((s) => s.movieId);
    return likes.map((id) => movieMap.get(id)).filter(Boolean);
  }

  if (playerIds.length < 2) return [];
  const [p1, p2] = playerIds;
  const likes1 = new Set(
    (room.players[p1]?.swipes || []).filter((s) => s.dir === 'like').map((s) => s.movieId)
  );
  const likes2 = new Set(
    (room.players[p2]?.swipes || []).filter((s) => s.dir === 'like').map((s) => s.movieId)
  );

  const matchedIds = [...likes1].filter((id) => likes2.has(id));
  return matchedIds.map((id) => movieMap.get(id)).filter(Boolean);
}

export function serializeRoomForPlayer(room, playerId) {
  const player = room.players[playerId];
  const partnerId = Object.keys(room.players).find((id) => id !== playerId);
  const partner = partnerId ? room.players[partnerId] : null;
  const partnerOnline = partner ? Date.now() - partner.lastSeen < 15000 : false;

  const matches = computeMatches(room);
  const swipedIds = new Set((player?.swipes || []).map((s) => s.movieId));
  const remainingMovies = room.movies.filter((m) => !swipedIds.has(m.id));

  return {
    code: room.code,
    solo: Boolean(room.solo),
    status: room.status, // 'waiting' | 'swiping' | 'completed'
    endMode: room.endMode || 'matches', // 'matches' | 'deck'
    deckSize: room.deckSize || 20,
    swipedCount: player ? player.swipes.length : 0,
    filters: room.filters,
    targetMatches: room.targetMatches,
    mode: room.mode,
    page: room.page || 1,
    totalPages: room.totalPages || 1,
    playerId,
    isHost: player?.isHost ?? false,
    partnerJoined: Boolean(partner),
    partnerOnline,
    partnerSwipedCount: partner ? partner.swipes.length : 0,
    canUndo: Boolean(player && player.swipes.length > 0),
    remainingMovies,
    totalLoadedMovies: room.movies.length,
    matches,
    randomPickId: room.randomPickId || null,
  };
}

export async function createRoom({
  filters = {},
  targetMatches = 3,
  solo = false,
  endMode = 'matches',
  deckSize = 20,
}) {
  const normalizedFilters = {
    mediaType: filters.mediaType === 'tv' ? 'tv' : 'movie',
    providers: Array.isArray(filters.providers) ? filters.providers.map(Number) : [],
    genres: Array.isArray(filters.genres) ? filters.genres.map(Number) : [],
    keywords: Array.isArray(filters.keywords) ? filters.keywords.map(String) : [],
    minYear: Number(filters.minYear) || 1990,
    maxYear: Number(filters.maxYear) || 2026,
    minRating: Number(filters.minRating) || 0,
    originalLanguage: typeof filters.originalLanguage === 'string' ? filters.originalLanguage : '',
    sortBy: typeof filters.sortBy === 'string' ? filters.sortBy : 'popularity.desc',
    similarTo:
      filters.similarTo && filters.similarTo.id
        ? {
            id: Number(filters.similarTo.id),
            title: String(filters.similarTo.title || ''),
            mediaType: filters.similarTo.mediaType === 'tv' ? 'tv' : 'movie',
          }
        : null,
    similarToList: Array.isArray(filters.similarToList)
      ? filters.similarToList
          .filter((s) => s && s.id)
          .slice(0, 3)
          .map((s) => ({
            id: Number(s.id),
            title: String(s.title || ''),
            mediaType: s.mediaType === 'tv' ? 'tv' : 'movie',
          }))
      : [],
    includeWatched: Boolean(filters.includeWatched),
  };

  const clampedTarget = Math.max(1, Math.min(10, Number(targetMatches) || 3));
  const clampedDeck = Math.max(5, Math.min(50, Number(deckSize) || 20));
  const resolvedEndMode = endMode === 'deck' ? 'deck' : 'matches';

  const { items, totalPages, mode } = await fetchDiscover({
    ...normalizedFilters,
    page: 1,
  });

  let movies = shuffleWithSeed(items);
  let loadedPage = 1;

  // If deck mode needs more than 1 page (TMDB returns ~20 per page), fetch page 2 upfront
  if (resolvedEndMode === 'deck' && movies.length < clampedDeck && totalPages > 1) {
    try {
      const p2 = await fetchDiscover({ ...normalizedFilters, page: 2 });
      const seen = new Set(movies.map((m) => m.id));
      movies.push(...shuffleWithSeed(p2.items.filter((m) => !seen.has(m.id))));
      loadedPage = 2;
    } catch {
      // ignore
    }
  }

  if (resolvedEndMode === 'deck' && movies.length > clampedDeck) {
    movies = movies.slice(0, clampedDeck);
  }

  const code = generateRoomCode();
  const hostId = generatePlayerId();

  const room = {
    code,
    solo: Boolean(solo),
    status: solo ? 'swiping' : 'waiting',
    endMode: resolvedEndMode,
    deckSize: resolvedEndMode === 'deck' ? Math.min(clampedDeck, movies.length || clampedDeck) : clampedDeck,
    filters: normalizedFilters,
    targetMatches: clampedTarget,
    mode,
    page: loadedPage,
    totalPages,
    movies,
    players: {
      [hostId]: {
        isHost: true,
        swipes: [],
        lastSeen: Date.now(),
      },
    },
    randomPickId: null,
    createdAt: Date.now(),
  };

  await setRoomData(code, room);
  return serializeRoomForPlayer(room, hostId);
}

export async function joinRoom(code, existingPlayerId) {
  const room = await getRoomData(code);
  if (!room) {
    return { error: 'Místnost s tímto kódem neexistuje nebo už vypršela.', status: 404 };
  }

  if (existingPlayerId && room.players[existingPlayerId]) {
    room.players[existingPlayerId].lastSeen = Date.now();
    await setRoomData(room.code, room);
    return serializeRoomForPlayer(room, existingPlayerId);
  }

  const playerIds = Object.keys(room.players);
  if (playerIds.length >= 2) {
    return { error: 'Tato místnost už je plná (jsou v ní oba partneři).', status: 409 };
  }

  const guestId = generatePlayerId();
  room.players[guestId] = {
    isHost: false,
    swipes: [],
    lastSeen: Date.now(),
  };

  if (room.status === 'waiting') {
    room.status = 'swiping';
  }

  await setRoomData(room.code, room);
  return serializeRoomForPlayer(room, guestId);
}

export async function getRoomState(code, playerId) {
  const room = await getRoomData(code);
  if (!room) {
    return { error: 'Místnost nebyla nalezena.', status: 404 };
  }
  if (!playerId || !room.players[playerId]) {
    return { error: 'Nejsi členem této místnosti.', status: 403 };
  }

  room.players[playerId].lastSeen = Date.now();
  await setRoomData(room.code, room);
  return serializeRoomForPlayer(room, playerId);
}

export async function submitSwipe(code, playerId, movieId, direction) {
  const room = await getRoomData(code);
  if (!room) return { error: 'Místnost nebyla nalezena.', status: 404 };
  const player = room.players[playerId];
  if (!player) return { error: 'Nejsi členem této místnosti.', status: 403 };

  const numericId = Number(movieId);
  const dir = direction === 'like' ? 'like' : 'pass';
  player.lastSeen = Date.now();

  // Prevent duplicate swipe on same movie
  if (!player.swipes.some((s) => s.movieId === numericId)) {
    player.swipes.push({ movieId: numericId, dir, at: Date.now() });
  }

  const matches = computeMatches(room);
  const isNewMatch = dir === 'like' && matches.some((m) => m.id === numericId);

  if (room.status === 'swiping') {
    if (room.endMode === 'deck') {
      const allDone = Object.values(room.players).every(
        (p) => p.swipes.length >= room.movies.length
      );
      if (allDone) {
        room.status = 'completed';
      }
    } else if (matches.length >= room.targetMatches) {
      room.status = 'completed';
    }
  }

  // Load next page if player is running low on unseen movies (only in matches mode)
  const unseenCount = room.movies.length - player.swipes.length;
  if (room.endMode !== 'deck' && unseenCount <= 5 && room.page < room.totalPages) {
    try {
      const nextPage = room.page + 1;
      const { items } = await fetchDiscover({ ...room.filters, page: nextPage });
      const existingIds = new Set(room.movies.map((m) => m.id));
      const fresh = items.filter((m) => !existingIds.has(m.id));
      room.movies.push(...shuffleWithSeed(fresh));
      room.page = nextPage;
    } catch {
      // Ignore pagination errors silently; existing queue still works
    }
  }

  await setRoomData(room.code, room);
  return {
    ...serializeRoomForPlayer(room, playerId),
    newMatch: isNewMatch ? matches.find((m) => m.id === numericId) : null,
  };
}

export async function undoSwipe(code, playerId) {
  const room = await getRoomData(code);
  if (!room) return { error: 'Místnost nebyla nalezena.', status: 404 };
  const player = room.players[playerId];
  if (!player) return { error: 'Nejsi členem této místnosti.', status: 403 };

  player.lastSeen = Date.now();
  if (player.swipes.length > 0) {
    player.swipes.pop();
  }

  await setRoomData(room.code, room);
  return serializeRoomForPlayer(room, playerId);
}

export async function continueSwiping(code, playerId) {
  const room = await getRoomData(code);
  if (!room) return { error: 'Místnost nebyla nalezena.', status: 404 };
  if (!room.players[playerId]) return { error: 'Nejsi členem této místnosti.', status: 403 };

  const currentMatches = computeMatches(room).length;
  room.targetMatches = Math.max(room.targetMatches + 3, currentMatches + 3);
  room.status = 'swiping';
  room.randomPickId = null;

  await setRoomData(room.code, room);
  return serializeRoomForPlayer(room, playerId);
}

export async function pickRandomMatch(code, playerId) {
  const room = await getRoomData(code);
  if (!room) return { error: 'Místnost nebyla nalezena.', status: 404 };
  if (!room.players[playerId]) return { error: 'Nejsi členem této místnosti.', status: 403 };

  const matches = computeMatches(room);
  if (matches.length === 0) {
    return { error: 'Zatím nemáte žádné společné matche.', status: 400 };
  }

  const winner = matches[crypto.randomInt(0, matches.length)];
  room.randomPickId = winner.id;

  await setRoomData(room.code, room);
  return serializeRoomForPlayer(room, playerId);
}
