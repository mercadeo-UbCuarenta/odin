// Capa de datos con dos motores y la misma interfaz:
// - Supabase (producción): REST con la clave de servicio, solo desde el servidor.
// - Local (desarrollo): un archivo JSON con datos ficticios. Nunca se activa en Vercel.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
class Conflicto extends Error {}

// ---------------- Supabase ----------------
async function rest(metodo, ruta, body, extra = {}) {
  const url = process.env.SUPABASE_URL.trim().replace(/\/+$/, '').replace(/\/(rest|auth)\/v1$/, ''), key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY no configurada');
  const r = await fetch(url + ruta, { method: metodo, headers: { apikey: key, ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}), 'Content-Type': 'application/json', ...extra }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text();
  if (!r.ok) { const e = new Error(`Supabase ${metodo} ${ruta.split('?')[0]}: ${r.status}`); e.status = r.status; e.detalle = t.slice(0, 300); throw e; }
  return t ? JSON.parse(t) : null;
}
const filtro = (f) => Object.entries(f).flatMap(([k, v]) => [].concat(v).map((x) => `&${k}=${encodeURIComponent(x)}`)).join('');
const DEVOLVER = { Prefer: 'return=representation' };
const supabase = {
  async leer(tabla, f = {}, orden = 'id') {
    const filas = [];
    for (let i = 0; ; i += 1000) { const l = await rest('GET', `/rest/v1/${tabla}?select=*${filtro(f)}&order=${orden}&limit=1000&offset=${i}`); filas.push(...l); if (l.length < 1000) return filas; }
  },
  async crear(tabla, fila) { return (await rest('POST', `/rest/v1/${tabla}`, fila, DEVOLVER))[0]; },
  async cambiar(tabla, f, c) { return rest('PATCH', `/rest/v1/${tabla}?select=*${filtro(f)}`, c, DEVOLVER); },
  async borrar(tabla, f) { await rest('DELETE', `/rest/v1/${tabla}?${filtro(f).slice(1)}`); },
  async gestionar(id, version, cambios, movimientos, usuario) {
    const r = await rest('POST', '/rest/v1/rpc/gestionar', { p_id: id, p_version: version, p_cambios: cambios, p_movimientos: movimientos, p_usuario: usuario });
    if (!r || !r.id) throw new Conflicto();
    return r;
  },
  async crearCaso(fila, texto, usuario) { return rest('POST', '/rest/v1/rpc/crear_caso', { p_caso: fila, p_texto: texto, p_usuario: usuario }); },
  async entrar(correo, clave) {
    try { return (await rest('POST', '/auth/v1/token?grant_type=password', { email: correo, password: clave })).user.id; } catch (e) { if (e.status === 400 || e.status === 422) return null; throw e; }
  },
  async crearUsuario(correo, clave) {
    try { return (await rest('POST', '/auth/v1/admin/users', { email: correo, password: clave, email_confirm: true })).id; } catch (e) { if (e.status === 422) return null; throw e; }
  },
  async borrarUsuario(uid) { await rest('DELETE', `/auth/v1/admin/users/${encodeURIComponent(uid)}`); },
  async ponerClave(uid, clave) { await rest('PUT', `/auth/v1/admin/users/${encodeURIComponent(uid)}`, { password: clave }); },
};

// ---------------- Local ----------------
const ARCHIVO = () => process.env.LOCAL_DB || path.join(__dirname, '..', '..', 'data', '.local-db.json');
const abrir = () => { const a = ARCHIVO(); if (!fs.existsSync(a)) { fs.mkdirSync(path.dirname(a), { recursive: true }); guardar(require('../../scripts/semilla').base(hash)); } return JSON.parse(fs.readFileSync(a, 'utf8')); };
const guardar = (d) => fs.writeFileSync(ARCHIVO(), JSON.stringify(d));
const hash = (clave, sal = crypto.randomBytes(12).toString('hex')) => `${sal}:${crypto.scryptSync(clave, sal, 32).toString('hex')}`;
const cumple = (x, f) => Object.entries(f).every(([k, l]) => [].concat(l).every((c) => {
  const [, op, v] = /^(\w+)\.(.*)$/.exec(c), a = x[k];
  if (op === 'eq') return String(a) === v; if (op === 'neq') return String(a) !== v;
  if (a == null) return false; return op === 'gte' ? a >= v : op === 'lt' ? a < v : false;
}));
const local = {
  async leer(t, f = {}, orden = 'id') { const [k, d] = orden.split('.'); return abrir()[t].filter((x) => cumple(x, f)).sort((a, b) => (a[k] > b[k] ? 1 : a[k] < b[k] ? -1 : 0) * (d === 'desc' ? -1 : 1)); },
  async crear(t, fila) { const d = abrir(), x = { id: ++d.seq, creado_en: new Date().toISOString(), ...fila }; d[t].push(x); guardar(d); return x; },
  async cambiar(t, f, c) { const d = abrir(), l = d[t].filter((x) => cumple(x, f)); l.forEach((x) => Object.assign(x, c)); guardar(d); return l; },
  async borrar(t, f) { const d = abrir(); d[t] = d[t].filter((x) => !cumple(x, f)); guardar(d); },
  async gestionar(id, version, c, movs, usuario) {
    const d = abrir(), x = d.casos.find((y) => y.id === id && y.version === version);
    if (!x) throw new Conflicto();
    const ahora = new Date().toISOString(); Object.assign(x, c, { version: version + 1, actualizado_en: ahora });
    movs.forEach((texto) => d.movimientos.push({ id: ++d.seq, caso_id: id, texto, usuario, creado_en: ahora })); guardar(d); return x;
  },
  async crearCaso(fila, texto, usuario) {
    const d = abrir(), ahora = new Date().toISOString(), id = ++d.seq, x = { estado: 'pendiente', version: 1, recibido_en: ahora, actualizado_en: ahora, ...fila, id };
    d.casos.push(x); d.movimientos.push({ id: ++d.seq, caso_id: id, texto, usuario, creado_en: ahora }); guardar(d); return x;
  },
  async entrar(correo, clave) { const u = abrir().claves.find((x) => x.correo === correo); return u && hash(clave, u.hash.split(':')[0]) === u.hash ? u.uid : null; },
  async crearUsuario(correo, clave) { const d = abrir(); if (d.claves.some((x) => x.correo === correo)) return null; const uid = crypto.randomUUID(); d.claves.push({ uid, correo, hash: hash(clave) }); guardar(d); return uid; },
  async borrarUsuario(uid) { const d = abrir(); d.claves = d.claves.filter((x) => x.uid !== uid); guardar(d); },
  async ponerClave(uid, clave) { const d = abrir(); d.claves.find((x) => x.uid === uid).hash = hash(clave); guardar(d); },
};
module.exports = new Proxy({ Conflicto }, { get(o, k) {
  if (k in o) return o[k];
  return async (...a) => {
    if (!process.env.SUPABASE_URL && process.env.VERCEL) throw new Error('SUPABASE_URL no configurada');
    return (process.env.SUPABASE_URL ? supabase : local)[k](...a);
  };
} });
