import { fetchOmdbRatings } from '../lib/ratings.js';
import { fetchDetails } from '../lib/tmdb.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const { type = 'movie', id = '', title = '', year = '' } = req.query;

  let imdbId = '';
  if (id) {
    try {
      const details = await fetchDetails(type === 'tv' ? 'tv' : 'movie', id);
      imdbId = details?.imdbId || '';
    } catch {
      // ignore
    }
  }

  const ratings = await fetchOmdbRatings({
    imdbId,
    title: String(title),
    year: Number(year) || 0,
  });

  res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
  return res.status(200).json({ ...ratings, imdbId: imdbId || null });
}
