import { fetchDiscover } from '../lib/tmdb.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  try {
    const { filters = {}, page = 1, countOnly = false } = req.body || {};
    const data = await fetchDiscover({
      ...filters,
      page: Number(page) || 1,
      countOnly: Boolean(countOnly),
    });
    return res.status(200).json(data);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Nepodařilo se načíst další filmy.' });
  }
}
