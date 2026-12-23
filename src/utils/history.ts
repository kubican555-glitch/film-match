import type { RoomState } from '../types';

const HISTORY_KEY = 'filmmatch_history_v1';
const MAX_ENTRIES = 20;

export interface HistoryMatchItem {
  id: number;
  mediaType: 'movie' | 'tv';
  title: string;
  originalTitle: string;
  year: number;
  rating: number;
  poster: string;
}

export interface HistoryEntry {
  id: string; // room code
  updatedAt: number;
  solo: boolean;
  mediaType: 'movie' | 'tv';
  matches: HistoryMatchItem[];
  randomPickId: number | null;
}

export function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSessionToHistory(room: RoomState) {
  if (!room || !room.matches || room.matches.length === 0) return;
  try {
    const existing = loadHistory().filter((e) => e.id !== room.code);
    const entry: HistoryEntry = {
      id: room.code,
      updatedAt: Date.now(),
      solo: Boolean(room.solo),
      mediaType: room.filters?.mediaType === 'tv' ? 'tv' : 'movie',
      matches: room.matches.map((m) => ({
        id: m.id,
        mediaType: m.mediaType,
        title: m.title,
        originalTitle: m.originalTitle,
        year: m.year,
        rating: m.rating,
        poster: m.poster,
      })),
      randomPickId: room.randomPickId || null,
    };
    const next = [entry, ...existing].slice(0, MAX_ENTRIES);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

export function deleteHistoryEntry(id: string): HistoryEntry[] {
  const next = loadHistory().filter((e) => e.id !== id);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function clearHistory(): HistoryEntry[] {
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch {
    // ignore
  }
  return [];
}
