// Loads a web/*.js worker script in Node: the scripts import the decoder by the absolute URL path /src/..., which only the
// browser/server can resolve, so the text is rewritten to a file URL in a temp copy; `self` is a stub with a recorded postMessage.
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export async function loadWorker(file) {
  const srcUrl = new URL('../../src', import.meta.url).href;
  const text = readFileSync(new URL('../../web/' + file, import.meta.url), 'utf8').replace(/'\/src\//g, `'${srcUrl}/`);
  const dir = mkdtempSync(join(tmpdir(), 'mp3pb-worker-'));
  const path = join(dir, file.replace(/\.js$/, '.mjs'));
  writeFileSync(path, text);
  const posts = [];
  globalThis.self = { onmessage: null, postMessage: (m, t) => posts.push(m) };
  await import(pathToFileURL(path).href);
  const self_ = globalThis.self;
  return { posts, send: (data) => self_.onmessage({ data }) };
}
