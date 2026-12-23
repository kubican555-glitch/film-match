import {
  continueSwiping,
  getRoomState,
  joinRoom,
  pickRandomMatch,
  submitSwipe,
  undoSwipe,
} from '../../lib/rooms.js';

export default async function handler(req, res) {
  const code = String(req.query.code || '').toUpperCase();
  if (!code) {
    return res.status(400).json({ error: 'Chybí kód místnosti.' });
  }

  try {
    if (req.method === 'GET') {
      const playerId = String(req.query.playerId || '');
      const result = await getRoomState(code, playerId);
      if (result.error) return res.status(result.status || 400).json({ error: result.error });
      return res.status(200).json(result);
    }

    if (req.method === 'POST') {
      const { action, playerId, movieId, direction } = req.body || {};
      let result;

      switch (action) {
        case 'join':
          result = await joinRoom(code, playerId);
          break;
        case 'swipe':
          result = await submitSwipe(code, playerId, movieId, direction);
          break;
        case 'undo':
          result = await undoSwipe(code, playerId);
          break;
        case 'continue':
          result = await continueSwiping(code, playerId);
          break;
        case 'pick-random':
          result = await pickRandomMatch(code, playerId);
          break;
        default:
          return res.status(400).json({ error: 'Neznámá akce.' });
      }

      if (result.error) return res.status(result.status || 400).json({ error: result.error });
      return res.status(200).json(result);
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Interní chyba serveru.' });
  }
}
