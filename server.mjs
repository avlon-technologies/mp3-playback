// Minimal dependency-free static server for mp3-playback.  Usage: node server.mjs [--port 8731] [--test-hooks]
// Serves web/ at / and src/ at /src/.  With --test-hooks it also accepts POST /__capture/<name> (used by the
// verification harness to save the PCM tapped at the audio output) and serves test MP3s at /__fixtures/.
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const argv = process.argv.slice(2);
const port = Number(argv[argv.indexOf('--port') + 1]) || Number(process.env.PORT) || 8731;
const testHooks = argv.includes('--test-hooks');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.mp3': 'audio/mpeg',
  '.ico': 'image/x-icon', '.png': 'image/png',
};

function safeJoin(base, rel) {
  const p = resolve(base, '.' + sep + normalize(decodeURIComponent(rel)).replace(/^([/\\])+/, ''));
  return p.startsWith(resolve(base)) ? p : null;
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (testHooks && req.method === 'POST' && url.pathname.startsWith('/__capture/')) {
      const name = url.pathname.slice('/__capture/'.length).replace(/[^\w.-]/g, '_');
      const chunks = [];
      for await (const c of req) chunks.push(c);
      await mkdir(join(root, 'out', 'captures'), { recursive: true });
      await writeFile(join(root, 'out', 'captures', name), Buffer.concat(chunks));
      res.writeHead(204, { 'Access-Control-Allow-Origin': '*' }).end();
      return;
    }
    let file;
    if (testHooks && url.pathname.startsWith('/__fixtures/')) file = safeJoin(join(root, 'testdata'), url.pathname.slice('/__fixtures/'.length));
    else if (url.pathname.startsWith('/src/')) file = safeJoin(join(root, 'src'), url.pathname.slice(5));
    else file = safeJoin(join(root, 'web'), url.pathname === '/' ? 'index.html' : url.pathname);
    if (!file) { res.writeHead(403).end('forbidden'); return; }
    const st = await stat(file).catch(() => null);
    if (!st || !st.isFile()) { res.writeHead(404).end('not found'); return; }
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
    res.end(body);
  } catch (e) {
    res.writeHead(500).end(String(e && e.message));
  }
});
server.listen(port, '127.0.0.1', () => console.log(`mp3-playback running at http://localhost:${port}/` + (testHooks ? '  (test hooks enabled)' : '')));
