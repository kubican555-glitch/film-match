import { searchTitles } from '../lib/tmdb.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const { type = 'movie', q = '' } = req.query;
  try {
    const results = await searchTitles({
      mediaType: type === 'tv' ? 'tv' : 'movie',
      query: String(q),
    });
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).json({ results });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Vyhledávání selhalo.' });
  }
}
