import 'dotenv/config';
import express from 'express';
import metaHandler from './api/meta.js';
import detailsHandler from './api/details.js';
import searchHandler from './api/search.js';
import roomsIndexHandler from './api/rooms/index.js';
import roomCodeHandler from './api/rooms/[code].js';

const app = express();
app.use(express.json());

app.all('/api/meta', (req, res) => metaHandler(req, res));
app.all('/api/details', (req, res) => detailsHandler(req, res));
app.all('/api/search', (req, res) => searchHandler(req, res));
app.all('/api/rooms', (req, res) => roomsIndexHandler(req, res));
app.all('/api/rooms/:code', (req, res) => {
  req.query = { ...req.query, code: req.params.code };
  return roomCodeHandler(req, res);
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`FilmMatch local API server running on http://localhost:${PORT}`);
});
