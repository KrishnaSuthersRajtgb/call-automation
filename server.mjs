import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');

function loadEnv(envPath) {
  const vars = {};
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const raw of lines) {
      const line = raw.trim();
      if (!line || line.startsWith('#') || !line.includes('=')) continue;
      const idx = line.indexOf('=');
      vars[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
    }
  }
  return { ...vars, ...process.env };
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg'
};

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (req.method === 'GET' && url.pathname === '/api/health') {
    const env = loadEnv(path.join(__dirname, '.env'));
    return sendJson(res, 200, {
      ok: true,
      brandName: env.BRAND_NAME || 'Glow Beauty',
      agentConfigured: Boolean(env.ULTRAVOX_API_KEY && env.ULTRAVOX_AGENT_ID)
    });
  }

  if (req.method === 'POST' && url.pathname === '/api/calls') {
    const env = loadEnv(path.join(__dirname, '.env'));
    const apiKey = env.ULTRAVOX_API_KEY;
    const agentId = env.ULTRAVOX_AGENT_ID;

    if (!apiKey || !agentId) {
      return sendJson(res, 500, {
        error: 'ULTRAVOX_API_KEY or ULTRAVOX_AGENT_ID is missing in .env'
      });
    }

    try {
      const body = await readBody(req);
      const customerName = String(body.customerName || 'Guest').trim() || 'Guest';

      const upstream = await fetch(`https://api.ultravox.ai/api/agents/${agentId}/calls`, {
        method: 'POST',
        headers: {
          'X-API-Key': apiKey,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          templateContext: { customerName }
        })
      });

      const payload = await upstream.json();
      if (!upstream.ok) {
        return sendJson(res, upstream.status, {
          error: payload.detail || payload.message || 'Ultravox call creation failed'
        });
      }

      return sendJson(res, 200, {
        callId: payload.callId,
        joinUrl: payload.joinUrl
      });
    } catch (err) {
      return sendJson(res, 500, { error: err.message || 'Internal server error' });
    }
  }

  // Static files from public/
  const relPath = url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\/+/, '');
  const filePath = path.join(PUBLIC_DIR, relPath);
  if (!filePath.startsWith(PUBLIC_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    return res.end('Not Found');
  }

  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

const PORT = Number(process.env.PORT) || 3000;
server.listen(PORT, () => {
  console.log(`Glow Beauty Support Frontend running at http://localhost:${PORT}`);
});
