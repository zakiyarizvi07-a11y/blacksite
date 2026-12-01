import path from 'node:path';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT || 3001);
const DB_PATH = process.env.BLACKSITE_DB_PATH || path.resolve(process.cwd(), 'data', 'blacksite.sqlite');
const STATIC_DIR = path.resolve(process.cwd(), 'dist');

const { app } = createApp(DB_PATH, STATIC_DIR);

app.listen(PORT, () => {
  console.log(`[BLACKSITE] API server listening on http://localhost:${PORT}`);
});
