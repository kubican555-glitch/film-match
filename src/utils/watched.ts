const WATCHED_KEY = 'filmmatch_watched_v1';

export function watchedKey(mediaType: 'movie' | 'tv', id: number): string {
  return `${mediaType}:${id}`;
}

export function loadWatchedKeys(): Set<string> {
  try {
    const raw = localStorage.getItem(WATCHED_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((x): x is string => typeof x === 'string'));
  } catch {
    return new Set();
  }
}

function saveWatchedKeys(keys: Set<string>) {
  try {
    localStorage.setItem(WATCHED_KEY, JSON.stringify([...keys]));
  } catch {
    // ignore storage quota errors
  }
}

export function isWatched(mediaType: 'movie' | 'tv', id: number): boolean {
  return loadWatchedKeys().has(watchedKey(mediaType, id));
}

export function markWatched(mediaType: 'movie' | 'tv', id: number): Set<string> {
  const next = loadWatchedKeys();
  next.add(watchedKey(mediaType, id));
  saveWatchedKeys(next);
  return next;
}

export function unmarkWatched(mediaType: 'movie' | 'tv', id: number): Set<string> {
  const next = loadWatchedKeys();
  next.delete(watchedKey(mediaType, id));
  saveWatchedKeys(next);
  return next;
}

export function toggleWatched(mediaType: 'movie' | 'tv', id: number): boolean {
  const key = watchedKey(mediaType, id);
  const next = loadWatchedKeys();
  let nowWatched: boolean;
  if (next.has(key)) {
    next.delete(key);
    nowWatched = false;
  } else {
    next.add(key);
    nowWatched = true;
  }
  saveWatchedKeys(next);
  return nowWatched;
}

export function getWatchedCount(): number {
  return loadWatchedKeys().size;
}

export function clearWatched() {
  try {
    localStorage.removeItem(WATCHED_KEY);
  } catch {
    // ignore
  }
}
