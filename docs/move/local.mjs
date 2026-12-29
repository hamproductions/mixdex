import { createServer } from 'node:http'; import { readFileSync, existsSync, statSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
// Both addresses on one origin, like GitHub Pages. /vibe-code-creations/mixdex/ is the old app until /switch is opened.
const VCC = process.env.OLD_APP, NEW = 'https://hamproductions.github.io/mixdex/'; let moved = false; const cache = new Map();
const type = { html: 'text/html; charset=utf-8', js: 'application/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', m4a: 'audio/mp4', txt: 'text/plain' };
createServer(async (q, a) => {
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname); let body;
  if (p === '/switch') { moved = true; return a.end('moved'); }
  if (p === '/back') { moved = false; return a.end('back'); }
  const old = p.match(/^\/vibe-code-creations\/mixdex\/(.*)$/), now = p.match(/^\/mixdex\/(.*)$/);
  if (old) { const f = old[1] || 'index.html'; const here = moved && ['index.html', 'sw.js'].includes(f) ? `old/${f}` : moved && /^(assets|voices)\//.test(f) ? '' : `${VCC}/${f}`; if (here && existsSync(here) && statSync(here).isFile()) body = readFileSync(here); }
  if (now) { const f = now[1] || 'index.html'; if (!cache.has(f)) { const r = await fetch(NEW + f); cache.set(f, r.ok ? Buffer.from(await r.arrayBuffer()) : null); } body = cache.get(f); }
  if (!body) { a.writeHead(404); return a.end('not here'); }
  a.writeHead(200, { 'content-type': type[(p.endsWith('/') ? 'html' : p.split('.').pop())] ?? 'application/octet-stream', 'cache-control': 'max-age=0' }); a.end(body);
}).listen(4183, '127.0.0.1');
