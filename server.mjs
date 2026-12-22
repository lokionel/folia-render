import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import handleQq from '@yakult-green-tea/qq-music-api/serverless';
import { handleMigu } from './migu.mjs';

const PORT = process.env.PORT || 7860;
const DIST = new URL('./dist', import.meta.url).pathname;
const KUGOU_API = (process.env.KUGOU_API_BASE || 'http://127.0.0.1:3001').replace(/\/$/, '');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain', '.wasm': 'application/wasm',
};

async function toWebRequest(req) {
  const url = `http://${req.headers.host}${req.url}`;
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  return new Request(url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body });
}

async function sendWebResponse(res, webRes) {
  res.writeHead(webRes.status, Object.fromEntries(webRes.headers));
  if (webRes.body) {
    for await (const chunk of webRes.body) res.write(chunk);
  }
  res.end();
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname.startsWith('/api/qq')) {
      const path = url.pathname.slice('/api/qq'.length) || '/';
      const target = new URL(path + url.search, url.origin);
      const webReq = await toWebRequest(req);
      const qqReq = new Request(target, webReq);
      const out = await handleQq(qqReq, { QQ_SESSION_SECRET: process.env.QQ_SESSION_SECRET });
      return sendWebResponse(res, out);
    }
    if (url.pathname.startsWith('/api/migu')) {
      const webReq = await toWebRequest(req);
      const out = await handleMigu(webReq);
      return sendWebResponse(res, out);
    }
    if (url.pathname.startsWith('/kugou/') && KUGOU_API) {
      const target = KUGOU_API + url.pathname.slice('/kugou'.length) + url.search;
      const webReq = await toWebRequest(req);
      const out = await fetch(target, webReq);
      return sendWebResponse(res, out);
    }
    let filePath = normalize(join(DIST, url.pathname));
    if (!filePath.startsWith(DIST)) { res.writeHead(403); return res.end(); }
    try {
      const s = await stat(filePath);
      if (s.isDirectory()) filePath = join(filePath, 'index.html');
    } catch { filePath = join(DIST, 'index.html'); }
    const data = await readFile(filePath);
    res.writeHead(200, { 'Content-Type': MIME[extname(filePath)] || 'application/octet-stream' });
    res.end(data);
  } catch (e) {
    console.error(e);
    res.writeHead(502, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: String(e) }));
  }
});
server.listen(PORT, () => console.log(`Folia listening on ${PORT}`));
