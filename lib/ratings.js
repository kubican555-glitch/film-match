const ratingsCache = new Map();

export function hasOmdbKey() {
  return Boolean(process.env.OMDB_API_KEY && process.env.OMDB_API_KEY.trim().length > 3);
}

export async function fetchOmdbRatings({ imdbId = '', title = '', year = 0 }) {
  if (!hasOmdbKey()) {
    return { imdbRating: null, rottenTomatoes: null, metascore: null, configured: false };
  }

  const key = imdbId || `${(title || '').toLowerCase()}:${year || 0}`;
  if (!key) {
    return { imdbRating: null, rottenTomatoes: null, metascore: null, configured: true };
  }

  if (ratingsCache.has(key)) {
    return ratingsCache.get(key);
  }

  try {
    const url = new URL('https://www.omdbapi.com/');
    url.searchParams.set('apikey', process.env.OMDB_API_KEY.trim());
    if (imdbId) {
      url.searchParams.set('i', imdbId);
    } else {
      url.searchParams.set('t', title);
      if (year) url.searchParams.set('y', String(year));
    }

    const res = await fetch(url.toString(), { signal: AbortSignal.timeout(4000) });
    if (!res.ok) {
      return { imdbRating: null, rottenTomatoes: null, metascore: null, configured: true };
    }
    const data = await res.json();
    if (data.Response === 'False') {
      const empty = { imdbRating: null, rottenTomatoes: null, metascore: null, configured: true };
      ratingsCache.set(key, empty);
      return empty;
    }

    const imdbRating = data.imdbRating && data.imdbRating !== 'N/A' ? data.imdbRating : null;
    const rtEntry = (data.Ratings || []).find((r) => r.Source === 'Rotten Tomatoes');
    const rottenTomatoes = rtEntry?.Value && rtEntry.Value !== 'N/A' ? rtEntry.Value : null;
    const metascore = data.Metascore && data.Metascore !== 'N/A' ? data.Metascore : null;

    const result = { imdbRating, rottenTomatoes, metascore, configured: true };
    ratingsCache.set(key, result);
    return result;
  } catch {
    return { imdbRating: null, rottenTomatoes: null, metascore: null, configured: true };
  }
}
