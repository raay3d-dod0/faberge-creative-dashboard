// Vercel serverless entry: every path goes through the same handler as the local server.
import { handler } from '../src/app.js';
export default function vercelHandler(req, res) { return handler(req, res); }
