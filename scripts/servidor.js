// Servidor local: node scripts/servidor.js (lee .env.local; sin SUPABASE_URL usa datos ficticios en data/.local-db.json).
const http = require('http'), fs = require('fs'), path = require('path'), raiz = path.join(__dirname, '..'), env = path.join(raiz, '.env.local');
if (fs.existsSync(env)) for (const l of fs.readFileSync(env, 'utf8').split(/\r?\n/)) { const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.+?)\s*$/); if (m && !(m[1] in process.env)) process.env[m[1]] = m[2]; }
const api = require('../api/equipo'), TIPO = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
const cab = Object.fromEntries(require('../vercel.json').headers[0].headers.map((h) => [h.key, h.value]));
module.exports = http.createServer((req, res) => {
  const u = req.url.split('?')[0]; if (u === '/api/equipo') return api(req, res);
  const f = u === '/' ? 'index.html' : u.slice(1); if (!['index.html', 'app.js', 'app.css'].includes(f)) { res.writeHead(404); return res.end('No encontrado'); }
  res.writeHead(200, { ...cab, 'Content-Type': TIPO[f.split('.')[1]] + '; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(fs.readFileSync(path.join(raiz, f)));
});
if (require.main === module) module.exports.listen(process.env.PORT || 5600, () => console.log('http://localhost:' + (process.env.PORT || 5600)));
