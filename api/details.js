import { fetchDetails } from '../lib/tmdb.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const { type = 'movie', id } = req.query;
  if (!id) {
    return res.status(400).json({ error: 'Chybí ID filmu.' });
  }
  try {
    const details = await fetchDetails(type === 'tv' ? 'tv' : 'movie', id);
    if (!details) {
      return res.status(404).json({ error: 'Detail nebyl nalezen.' });
    }
    return res.status(200).json(details);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Nepodařilo se načíst detail.' });
  }
}
