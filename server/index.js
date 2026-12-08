// GlowBridge AI server.
// 1. POST /api/ai  – sends a prompt to Google Gemini and returns the text.
//    The API key stays on the server and is never sent to the browser.
// 2. Serves the built web app (dist/) in production.
import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '200kb' }));

const apiKey = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_MODEL || 'gemini-4-hydrogen';
const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;

// Simple per-IP rate limit so a shared demo link cannot exhaust the API quota.
const hits = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 20; // max 20 AI requests per minute per visitor
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, ai: Boolean(ai), model });
});

app.post('/api/ai', async (req, res) => {
  if (!ai) return res.status(503).json({ error: 'AI is not configured: set GEMINI_API_KEY on the server.' });
  if (rateLimited(req.ip)) return res.status(429).json({ error: 'Too many AI requests. Wait a minute and try again.' });

  const { prompt, json } = req.body || {};
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 60_000) {
    return res.status(400).json({ error: 'Invalid prompt.' });
  }
  try {
    const result = await ai.models.generateContent({
      model,
      contents: prompt,
      config: json ? { responseMimeType: 'application/json' } : undefined,
    });
    res.json({ text: result.text ?? '' });
  } catch (err) {
    console.error('Gemini error:', err?.message || err);
    res.status(502).json({ error: 'The AI service returned an error. Please try again.' });
  }
});

// Serve Vite dev middleware in development, or the production build in production.
const isProd = process.env.NODE_ENV === 'production' || process.env.npm_lifecycle_event === 'start';
if (isProd) {
  const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
  app.use(express.static(dist));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
} else {
  const { createServer } = await import('vite');
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: 'spa',
    plugins: [
      {
        name: 'disable-vite-client-ws',
        enforce: 'post',
        transform(code, id) {
          if (id.endsWith('/vite/dist/client/client.mjs') || id.endsWith('\\vite\\dist\\client\\client.mjs')) {
            return code.replace('transport.connect(createHMRHandler(handleMessage));', '/* HMR disabled */');
          }
        },
      },
    ],
  });
  app.use(vite.middlewares);
}

const port = Number(process.env.PORT) || 3000;
app.listen(port, '0.0.0.0', () => {
  console.log(`GlowBridge AI server on http://0.0.0.0:${port} (AI ${ai ? `on, model ${model}` : 'off: no GEMINI_API_KEY'})`);
});
