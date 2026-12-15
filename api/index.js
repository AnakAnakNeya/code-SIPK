import { createApp } from '../backend/src/app.js';
import { connectDB } from '../backend/src/config/db.js';

const app = createApp();

export default async function handler(req, res) {
  await connectDB();
  return app(req, res);
}
