import {
  MOOD_PRESETS,
  MOVIE_GENRES,
  ORIGINAL_LANGUAGES,
  STREAMING_PROVIDERS,
  TV_GENRES,
} from '../lib/demoData.js';
import { getStoreMode } from '../lib/store.js';
import { hasTmdbKey } from '../lib/tmdb.js';

export default function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  res.status(200).json({
    mode: hasTmdbKey() ? 'tmdb' : 'demo',
    store: getStoreMode(),
    providers: STREAMING_PROVIDERS,
    movieGenres: MOVIE_GENRES,
    tvGenres: TV_GENRES,
    languages: ORIGINAL_LANGUAGES,
    moods: MOOD_PRESETS,
  });
}
