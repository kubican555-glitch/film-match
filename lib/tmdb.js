import { DEMO_ITEMS, MOVIE_GENRES, TV_GENRES, filterDemoItems } from './demoData.js';

const TMDB_BASE = 'https://api.themoviedb.org/3';
const IMG_POSTER = 'https://image.tmdb.org/t/p/w500';
const IMG_BACKDROP = 'https://image.tmdb.org/t/p/w780';

const detailsCache = new Map();
const similarCache = new Map();
const SIMILAR_CACHE_TTL_MS = 10 * 60 * 1000;
const SIMILAR_PAGE_SIZE = 20;

export function hasTmdbKey() {
  return Boolean(process.env.TMDB_API_KEY && process.env.TMDB_API_KEY.trim().length > 5);
}

function genreMapFor(mediaType) {
  const list = mediaType === 'tv' ? TV_GENRES : MOVIE_GENRES;
  return new Map(list.map((g) => [g.id, g.name]));
}

async function tmdbFetch(path, params = {}, language = 'cs-CZ') {
  const apiKey = process.env.TMDB_API_KEY?.trim();
  const url = new URL(`${TMDB_BASE}${path}`);
  url.searchParams.set('language', language);
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== null && val !== '') {
      url.searchParams.set(key, String(val));
    }
  }

  const isBearer = apiKey.length > 40;
  const headers = { Accept: 'application/json' };
  if (isBearer) {
    headers.Authorization = `Bearer ${apiKey}`;
  } else {
    url.searchParams.set('api_key', apiKey);
  }

  const res = await fetch(url.toString(), { headers });
  if (!res.ok) {
    throw new Error(`TMDB API error ${res.status}`);
  }
  return res.json();
}

function mapRawItem(item, mediaType, gMap, providers = [], fallbackOverview = '') {
  const dateStr = mediaType === 'tv' ? item.first_air_date : item.release_date;
  const year = dateStr ? Number(dateStr.slice(0, 4)) : 0;
  const genreIds = item.genre_ids || [];
  const overview =
    (item.overview && item.overview.trim()) || fallbackOverview || 'Popis zatím není k dispozici.';
  return {
    id: item.id,
    mediaType,
    title: mediaType === 'tv' ? item.name : item.title,
    originalTitle: mediaType === 'tv' ? item.original_name : item.original_title,
    year,
    rating: Math.round((item.vote_average || 0) * 10) / 10,
    overview,
    poster: `${IMG_POSTER}${item.poster_path}`,
    backdrop: item.backdrop_path ? `${IMG_BACKDROP}${item.backdrop_path}` : null,
    genreIds,
    genres: genreIds.map((id) => gMap.get(id)).filter(Boolean).slice(0, 3),
    providers: providers.length > 0 ? providers : [],
    trailerKey: null,
  };
}

async function normalizeResults(endpoint, params, results, mediaType, providers = []) {
  // If any items are missing a Czech overview, fetch English fallback in one batch call
  const enOverviewMap = new Map();
  if (results.some((item) => !item.overview || !item.overview.trim())) {
    try {
      const enData = await tmdbFetch(endpoint, params, 'en-US');
      for (const item of enData.results || []) {
        if (item.overview && item.overview.trim()) {
          enOverviewMap.set(item.id, item.overview.trim());
        }
      }
    } catch {
      // ignore fallback error
    }
  }

  const gMap = genreMapFor(mediaType);
  return results.map((item) =>
    mapRawItem(item, mediaType, gMap, providers, enOverviewMap.get(item.id) || '')
  );
}

export async function searchTitles({ query = '', mediaType = 'movie' }) {
  const q = String(query || '').trim();
  if (q.length < 2) return [];

  if (!hasTmdbKey()) {
    const lower = q.toLowerCase();
    return DEMO_ITEMS.filter(
      (i) =>
        i.mediaType === mediaType &&
        (i.title.toLowerCase().includes(lower) || i.originalTitle.toLowerCase().includes(lower))
    )
      .slice(0, 6)
      .map((i) => ({
        id: i.id,
        mediaType: i.mediaType,
        title: i.title,
        originalTitle: i.originalTitle,
        year: i.year,
        rating: i.rating,
        poster: i.poster,
      }));
  }

  const endpoint = mediaType === 'tv' ? '/search/tv' : '/search/movie';
  const data = await tmdbFetch(
    endpoint,
    { query: q, include_adult: 'false', page: 1 },
    'cs-CZ'
  );

  return (data.results || [])
    .filter((item) => item.poster_path)
    .slice(0, 6)
    .map((item) => {
      const dateStr = mediaType === 'tv' ? item.first_air_date : item.release_date;
      return {
        id: item.id,
        mediaType,
        title: mediaType === 'tv' ? item.name : item.title,
        originalTitle: mediaType === 'tv' ? item.original_name : item.original_title,
        year: dateStr ? Number(dateStr.slice(0, 4)) : 0,
        rating: Math.round((item.vote_average || 0) * 10) / 10,
        poster: `${IMG_POSTER}${item.poster_path}`,
      };
    });
}

function getCachedSimilar(cacheKey) {
  const entry = similarCache.get(cacheKey);
  if (!entry) return null;
  if (Date.now() - entry.ts > SIMILAR_CACHE_TTL_MS) {
    similarCache.delete(cacheKey);
    return null;
  }
  return entry.items;
}

function setCachedSimilar(cacheKey, items) {
  if (similarCache.size > 40) {
    const oldestKey = similarCache.keys().next().value;
    similarCache.delete(oldestKey);
  }
  similarCache.set(cacheKey, { ts: Date.now(), items });
}

async function buildRankedSimilarList(mediaType, numericId) {
  const isTv = mediaType === 'tv';
  const seedEndpoint = isTv ? `/tv/${numericId}` : `/movie/${numericId}`;
  const discoverEndpoint = isTv ? '/discover/tv' : '/discover/movie';

  // 1. Fetch full seed profile (genres, keywords, director/creator, language, year)
  const seed = await tmdbFetch(
    seedEndpoint,
    { append_to_response: 'keywords,credits' },
    'cs-CZ'
  );

  const seedGenreIds = (seed.genres || []).map((g) => g.id);
  const seedGenreSet = new Set(seedGenreIds);
  const seedIsDoc = seedGenreSet.has(99);
  const seedIsAnimated = seedGenreSet.has(16);
  const seedIsTvMovie = seedGenreSet.has(10770);
  const seedLang = seed.original_language || '';
  const seedDateStr = isTv ? seed.first_air_date : seed.release_date;
  const seedYear = seedDateStr ? Number(seedDateStr.slice(0, 4)) : 0;

  const rawKeywords = isTv ? seed.keywords?.results || [] : seed.keywords?.keywords || [];
  const keywordIds = rawKeywords.map((k) => k.id).filter(Boolean);
  const topKeywordsBroad = keywordIds.slice(0, 8);
  const topKeywordsTight = keywordIds.slice(0, 4);
  const coreGenres = seedGenreIds.slice(0, 3);

  const directorId = isTv
    ? seed.created_by?.[0]?.id || null
    : (seed.credits?.crew || []).find((c) => c.job === 'Director')?.id || null;

  // 2. Gather candidate pools in parallel
  const tasks = {
    rec1: tmdbFetch(`${seedEndpoint}/recommendations`, { page: 1 }, 'cs-CZ'),
    rec2: tmdbFetch(`${seedEndpoint}/recommendations`, { page: 2 }, 'cs-CZ'),
    sim1: tmdbFetch(`${seedEndpoint}/similar`, { page: 1 }, 'cs-CZ'),
    sim2: tmdbFetch(`${seedEndpoint}/similar`, { page: 2 }, 'cs-CZ'),
  };

  if (coreGenres.length > 0 && topKeywordsBroad.length > 0) {
    tasks.exactGenreKw = tmdbFetch(
      discoverEndpoint,
      {
        with_genres: coreGenres.slice(0, 2).join(','),
        with_keywords: topKeywordsBroad.join('|'),
        sort_by: 'vote_average.desc',
        'vote_count.gte': isTv ? 100 : 400,
        'vote_average.gte': 6.3,
        include_adult: 'false',
        page: 1,
      },
      'cs-CZ'
    );
  }

  if (topKeywordsTight.length > 0) {
    tasks.kwOnly = tmdbFetch(
      discoverEndpoint,
      {
        with_keywords: topKeywordsTight.join('|'),
        sort_by: 'vote_average.desc',
        'vote_count.gte': isTv ? 120 : 500,
        'vote_average.gte': 6.5,
        include_adult: 'false',
        page: 1,
      },
      'cs-CZ'
    );
  }

  if (directorId) {
    tasks.directorCredits = tmdbFetch(
      `/person/${directorId}/${isTv ? 'tv_credits' : 'movie_credits'}`,
      {},
      'cs-CZ'
    );
  }

  const keys = Object.keys(tasks);
  const settled = await Promise.allSettled(keys.map((k) => tasks[k]));
  const resultsByKey = {};
  keys.forEach((k, idx) => {
    resultsByKey[k] = settled[idx].status === 'fulfilled' ? settled[idx].value : null;
  });

  // 3. Merge candidates & track which signals matched each title
  const candidates = new Map();
  const upsert = (item, patch) => {
    if (!item || !item.id || item.id === numericId || !item.poster_path) return;
    let entry = candidates.get(item.id);
    if (!entry) {
      entry = {
        item,
        recRank: null,
        simRank: null,
        inExactGenreKw: false,
        inKwOnly: false,
        sameDirector: false,
      };
      candidates.set(item.id, entry);
    }
    if (patch.recRank !== undefined && (entry.recRank === null || patch.recRank < entry.recRank)) {
      entry.recRank = patch.recRank;
    }
    if (patch.simRank !== undefined && (entry.simRank === null || patch.simRank < entry.simRank)) {
      entry.simRank = patch.simRank;
    }
    if (patch.inExactGenreKw) entry.inExactGenreKw = true;
    if (patch.inKwOnly) entry.inKwOnly = true;
    if (patch.sameDirector) entry.sameDirector = true;
  };

  (resultsByKey.rec1?.results || []).forEach((item, idx) => upsert(item, { recRank: idx }));
  (resultsByKey.rec2?.results || []).forEach((item, idx) => upsert(item, { recRank: 20 + idx }));
  (resultsByKey.sim1?.results || []).forEach((item, idx) => upsert(item, { simRank: idx }));
  (resultsByKey.sim2?.results || []).forEach((item, idx) => upsert(item, { simRank: 20 + idx }));
  (resultsByKey.exactGenreKw?.results || []).forEach((item) =>
    upsert(item, { inExactGenreKw: true })
  );
  (resultsByKey.kwOnly?.results || []).forEach((item) => upsert(item, { inKwOnly: true }));

  if (resultsByKey.directorCredits) {
    const directed = (resultsByKey.directorCredits.crew || []).filter((c) =>
      isTv ? c.job === 'Creator' || c.job === 'Executive Producer' : c.job === 'Director'
    );
    directed.forEach((item) => upsert(item, { sameDirector: true }));
  }

  // 4. Filter noise and compute weighted similarity score
  const scored = [];
  for (const entry of candidates.values()) {
    const { item, recRank, simRank, inExactGenreKw, inKwOnly, sameDirector } = entry;
    const itemGenreIds = item.genre_ids || [];
    const voteCount = item.vote_count || 0;
    const voteAverage = item.vote_average || 0;

    // Drop documentaries, animation, or TV movie specials when the seed isn't one
    if (!seedIsDoc && itemGenreIds.includes(99)) continue;
    if (!seedIsAnimated && itemGenreIds.includes(16)) continue;
    if (!seedIsTvMovie && itemGenreIds.includes(10770)) continue;
    // Drop ultra-obscure filler unless directed by the same filmmaker
    if (voteCount < 60 && !sameDirector) continue;

    // Compute genre Jaccard overlap
    const sharedGenres = itemGenreIds.filter((g) => seedGenreSet.has(g)).length;
    const unionGenres = new Set([...seedGenreIds, ...itemGenreIds]).size || 1;
    const genreJaccard = sharedGenres / unionGenres;

    // Drop unrelated genres completely unless keyword/director matched strongly
    if (sharedGenres === 0 && !sameDirector && !inKwOnly) continue;

    let score = 0;

    // Genre overlap is foundational
    score += genreJaccard * 14;
    if (seedGenreIds.length > 0 && sharedGenres === Math.min(seedGenreIds.length, 3)) {
      score += 3;
    }

    // Source signals: curated TMDB recommendations + director carry strongest real-world taste signal
    let sourceCount = 0;
    if (recRank !== null) {
      score += 14 * Math.max(0.25, 1 - recRank / 45);
      sourceCount += 1;
    }
    if (simRank !== null) {
      score += 6 * Math.max(0.2, 1 - simRank / 45);
      sourceCount += 1;
    }
    if (inExactGenreKw) {
      score += 6;
      sourceCount += 1;
    }
    if (inKwOnly) {
      score += 4;
      sourceCount += 1;
    }
    if (sameDirector) {
      score += 12;
      sourceCount += 1;
    }

    // Multi-source consensus bonus: titles backed by multiple independent signals jump to top
    if (sourceCount >= 3) score += 9;
    else if (sourceCount === 2) score += 4;

    // Language & era proximity
    if (seedLang && item.original_language === seedLang) score += 2;
    const dateStr = isTv ? item.first_air_date : item.release_date;
    const itemYear = dateStr ? Number(dateStr.slice(0, 4)) : 0;
    if (seedYear && itemYear) {
      const diff = Math.abs(seedYear - itemYear);
      if (diff <= 12) score += 2;
      else if (diff <= 25) score += 1;
    }

    // Quality adjustment (favor acclaimed titles, penalize cheap knockoffs)
    score += Math.min(Math.max((voteAverage - 5.8) * 1.4, -4), 4);

    scored.push({ item, score });
  }

  scored.sort((a, b) => b.score - a.score);

  const gMap = genreMapFor(mediaType);
  return scored.slice(0, 100).map(({ item }) => mapRawItem(item, mediaType, gMap));
}

export async function fetchSimilar({ mediaType = 'movie', id, page = 1, countOnly = false }) {
  const numericId = Number(id);
  if (!hasTmdbKey()) {
    if (page > 1) return { items: [], totalPages: 1, totalResults: 0, mode: 'demo' };
    const seed = DEMO_ITEMS.find((i) => i.id === numericId);
    const similar = DEMO_ITEMS.filter(
      (i) =>
        i.mediaType === mediaType &&
        i.id !== numericId &&
        (!seed || i.genreIds.some((g) => seed.genreIds.includes(g)))
    );
    return { items: similar, totalPages: 1, totalResults: similar.length, mode: 'demo' };
  }

  const cacheKey = `${mediaType}:${numericId}`;
  let ranked = getCachedSimilar(cacheKey);
  if (!ranked) {
    ranked = await buildRankedSimilarList(mediaType, numericId);
    setCachedSimilar(cacheKey, ranked);
  }

  const totalResults = ranked.length;
  const totalPages = Math.max(1, Math.ceil(totalResults / SIMILAR_PAGE_SIZE));

  if (countOnly) {
    return {
      items: [],
      totalPages,
      totalResults,
      mode: 'tmdb',
    };
  }

  const start = (Math.max(1, page) - 1) * SIMILAR_PAGE_SIZE;
  const items = ranked.slice(start, start + SIMILAR_PAGE_SIZE);

  return {
    items,
    totalPages,
    totalResults,
    mode: 'tmdb',
  };
}

export async function fetchSimilarMultiple({ seeds = [], mediaType = 'movie', page = 1, countOnly = false }) {
  const validSeeds = seeds.filter((s) => s && s.id).slice(0, 3);
  if (validSeeds.length === 0) {
    return { items: [], totalPages: 1, totalResults: 0, mode: hasTmdbKey() ? 'tmdb' : 'demo' };
  }
  if (validSeeds.length === 1) {
    return fetchSimilar({
      mediaType: validSeeds[0].mediaType === 'tv' ? 'tv' : mediaType,
      id: validSeeds[0].id,
      page,
      countOnly,
    });
  }

  const seedIdSet = new Set(validSeeds.map((s) => Number(s.id)));
  const lists = await Promise.all(
    validSeeds.map((s) =>
      fetchSimilar({
        mediaType: s.mediaType === 'tv' ? 'tv' : mediaType,
        id: s.id,
        page: 1,
        countOnly: false,
      }).then((r) => {
        // If cached in TMDB mode we can fetch all pages cheaply, else use first page
        return r.items || [];
      })
    )
  );

  // Pull up to 100 ranked items per seed directly from cache in TMDB mode
  const fullLists = validSeeds.map((s, idx) => {
    const key = `${s.mediaType === 'tv' ? 'tv' : mediaType}:${Number(s.id)}`;
    return getCachedSimilar(key) || lists[idx] || [];
  });

  // Merge candidates and reward intersection across multiple seeds
  const merged = new Map();
  fullLists.forEach((list) => {
    list.forEach((item, rank) => {
      if (seedIdSet.has(item.id)) return;
      let entry = merged.get(item.id);
      if (!entry) {
        entry = { item, matchCount: 0, score: 0 };
        merged.set(item.id, entry);
      }
      entry.matchCount += 1;
      // Rank score: earlier in each seed's list scores higher
      entry.score += Math.max(1, 100 - rank) / 10;
    });
  });

  // Big consensus bonus for titles appearing in 2 or all 3 seed lists
  const ranked = [...merged.values()]
    .map((entry) => ({
      item: entry.item,
      total: entry.score + (entry.matchCount - 1) * 35,
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 100)
    .map((e) => e.item);

  const totalResults = ranked.length;
  const totalPages = Math.max(1, Math.ceil(totalResults / SIMILAR_PAGE_SIZE));

  if (countOnly) {
    return {
      items: [],
      totalPages,
      totalResults,
      mode: hasTmdbKey() ? 'tmdb' : 'demo',
    };
  }

  const start = (Math.max(1, page) - 1) * SIMILAR_PAGE_SIZE;
  return {
    items: ranked.slice(start, start + SIMILAR_PAGE_SIZE),
    totalPages,
    totalResults,
    mode: hasTmdbKey() ? 'tmdb' : 'demo',
  };
}

export async function fetchDiscover({
  mediaType = 'movie',
  providers = [],
  genres = [],
  keywords = [],
  minYear = 2000,
  maxYear = 2026,
  minRating = 6.0,
  originalLanguage = '',
  sortBy = 'popularity.desc',
  similarTo = null,
  similarToList = [],
  page = 1,
  countOnly = false,
}) {
  // Multi-seed similarity intersection takes precedence
  if (Array.isArray(similarToList) && similarToList.length > 0) {
    return fetchSimilarMultiple({
      seeds: similarToList,
      mediaType,
      page,
      countOnly,
    });
  }

  // Single seed fallback for backwards compatibility
  if (similarTo && similarTo.id) {
    return fetchSimilar({
      mediaType: similarTo.mediaType === 'tv' ? 'tv' : mediaType,
      id: similarTo.id,
      page,
      countOnly,
    });
  }

  if (!hasTmdbKey()) {
    if (page > 1) return { items: [], totalPages: 1, totalResults: 0, mode: 'demo' };
    const filtered = filterDemoItems({ mediaType, providers, genres, minYear, maxYear, minRating });
    const items = countOnly
      ? filtered
      : filtered.length > 0
        ? filtered
        : DEMO_ITEMS.filter((i) => i.mediaType === mediaType);
    return { items, totalPages: 1, totalResults: filtered.length, mode: 'demo' };
  }

  const endpoint = mediaType === 'tv' ? '/discover/tv' : '/discover/movie';
  const dateGteField = mediaType === 'tv' ? 'first_air_date.gte' : 'primary_release_date.gte';
  const dateLteField = mediaType === 'tv' ? 'first_air_date.lte' : 'primary_release_date.lte';
  const resolvedSort =
    sortBy === 'date.desc'
      ? mediaType === 'tv'
        ? 'first_air_date.desc'
        : 'primary_release_date.desc'
      : sortBy === 'vote_average.desc'
        ? 'vote_average.desc'
        : 'popularity.desc';

  const hasKeywords = Array.isArray(keywords) && keywords.length > 0;
  const params = {
    sort_by: resolvedSort,
    include_adult: 'false',
    watch_region: 'CZ',
    page,
    'vote_count.gte': hasKeywords ? 5 : resolvedSort === 'vote_average.desc' ? 200 : 20,
  };

  if (minYear) params[dateGteField] = `${minYear}-01-01`;
  if (maxYear) params[dateLteField] = `${maxYear}-12-31`;
  if (minRating > 0) params['vote_average.gte'] = minRating;
  if (originalLanguage) params.with_original_language = originalLanguage;
  if (providers.length > 0) params.with_watch_providers = providers.join('|');
  if (genres.length > 0) params.with_genres = genres.join('|');
  if (hasKeywords) params.with_keywords = keywords.join('|');

  const data = await tmdbFetch(endpoint, params, 'cs-CZ');
  if (countOnly) {
    return {
      items: [],
      totalPages: Math.min(data.total_pages || 0, 20),
      totalResults: data.total_results || 0,
      mode: 'tmdb',
    };
  }

  const results = (data.results || []).filter((item) => item.poster_path);
  const items = await normalizeResults(endpoint, params, results, mediaType, providers);

  return {
    items,
    totalPages: Math.min(data.total_pages || 1, 20),
    totalResults: data.total_results || items.length,
    mode: 'tmdb',
  };
}

export async function fetchDetails(mediaType, id) {
  const cacheKey = `${mediaType}:${id}`;
  if (detailsCache.has(cacheKey)) {
    return detailsCache.get(cacheKey);
  }

  if (!hasTmdbKey()) {
    const found = DEMO_ITEMS.find((i) => i.id === Number(id) && i.mediaType === mediaType);
    if (!found) return null;
    const result = {
      id: found.id,
      mediaType: found.mediaType,
      overview: found.overview,
      backdrop: found.backdrop || null,
      providers: found.providers,
      trailerKey: found.trailerKey,
      runtime: mediaType === 'movie' ? 128 : null,
      seasons: mediaType === 'tv' ? 2 : null,
      director: null,
      cast: [],
      imdbId: null,
    };
    detailsCache.set(cacheKey, result);
    return result;
  }

  const endpoint = mediaType === 'tv' ? `/tv/${id}` : `/movie/${id}`;
  const data = await tmdbFetch(
    endpoint,
    {
      append_to_response: 'videos,watch/providers,external_ids,credits',
      include_video_language: 'cs,en',
    },
    'cs-CZ'
  );

  let overview = data.overview && data.overview.trim() ? data.overview.trim() : '';
  if (!overview) {
    try {
      const enData = await tmdbFetch(endpoint, {}, 'en-US');
      overview = (enData.overview && enData.overview.trim()) || '';
    } catch {
      // ignore
    }
  }

  const czProviders = data['watch/providers']?.results?.CZ?.flatrate || [];
  const providerIds = czProviders.map((p) => p.provider_id);

  const videos = data.videos?.results || [];
  const trailer =
    videos.find((v) => v.site === 'YouTube' && v.type === 'Trailer' && v.iso_639_1 === 'cs') ||
    videos.find((v) => v.site === 'YouTube' && v.type === 'Trailer') ||
    videos.find((v) => v.site === 'YouTube');

  const director =
    mediaType === 'tv'
      ? (data.created_by || []).map((c) => c.name).slice(0, 2).join(', ') || null
      : (data.credits?.crew || []).find((c) => c.job === 'Director')?.name || null;

  const cast = (data.credits?.cast || []).slice(0, 6).map((person) => ({
    name: person.name,
    character: person.character || '',
  }));

  const result = {
    id: data.id,
    mediaType,
    overview: overview || 'Popis zatím není k dispozici.',
    backdrop: data.backdrop_path ? `${IMG_BACKDROP}${data.backdrop_path}` : null,
    providers: providerIds,
    trailerKey: trailer ? trailer.key : null,
    runtime: data.runtime || (data.episode_run_time?.[0] ?? null),
    seasons: mediaType === 'tv' ? data.number_of_seasons || null : null,
    director,
    cast,
    imdbId: data.external_ids?.imdb_id || data.imdb_id || null,
  };

  detailsCache.set(cacheKey, result);
  return result;
}
