import { useEffect, useState } from 'react';
import type { MovieItem } from '../types';

export interface ExternalRatings {
  imdbRating: string | null;
  rottenTomatoes: string | null;
  metascore: string | null;
  imdbId: string | null;
  configured: boolean;
}

const clientCache = new Map<number, ExternalRatings>();
const inFlight = new Map<number, Promise<ExternalRatings | null>>();

function fetchAndCache(movie: MovieItem): Promise<ExternalRatings | null> {
  const cached = clientCache.get(movie.id);
  if (cached) return Promise.resolve(cached);

  const existing = inFlight.get(movie.id);
  if (existing) return existing;

  const params = new URLSearchParams({
    type: movie.mediaType,
    id: String(movie.id),
    title: movie.originalTitle || movie.title || '',
    year: String(movie.year || ''),
  });

  const promise = fetch(`/api/ratings?${params.toString()}`)
    .then((r) => (r.ok ? r.json() : null))
    .then((data: ExternalRatings | null) => {
      if (data) clientCache.set(movie.id, data);
      return data;
    })
    .catch(() => null)
    .finally(() => {
      inFlight.delete(movie.id);
    });

  inFlight.set(movie.id, promise);
  return promise;
}

export function prefetchExternalRatings(movies: MovieItem[]) {
  for (const movie of movies) {
    if (movie && !clientCache.has(movie.id) && !inFlight.has(movie.id)) {
      fetchAndCache(movie);
    }
  }
}

export function useExternalRatings(movie: MovieItem | null): ExternalRatings | null {
  const [ratings, setRatings] = useState<ExternalRatings | null>(() =>
    movie ? clientCache.get(movie.id) || null : null
  );

  useEffect(() => {
    if (!movie) {
      setRatings(null);
      return;
    }
    const cached = clientCache.get(movie.id);
    if (cached) {
      setRatings(cached);
      return;
    }

    let active = true;
    setRatings(null);

    fetchAndCache(movie).then((data) => {
      if (active && data) setRatings(data);
    });

    return () => {
      active = false;
    };
  }, [movie?.id, movie?.mediaType, movie?.originalTitle, movie?.title, movie?.year]);

  return ratings;
}
