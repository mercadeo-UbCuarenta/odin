// Sesión sin estado en una cookie HttpOnly firmada. Incluye la versión de sesión del perfil:
// al cambiar la contraseña o desactivar a alguien, la versión sube y sus sesiones abiertas dejan de servir.
const crypto = require('crypto');
const COOKIE = 'equipo_s', DURA = 12 * 3600;
function secreto() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error('SESSION_SECRET ausente o corto (mínimo 32 caracteres)');
  return s;
}
const firma = (t) => crypto.createHmac('sha256', secreto()).update(t).digest('base64url');
const igual = (a, b) => crypto.timingSafeEqual(crypto.createHash('sha256').update(a).digest(), crypto.createHash('sha256').update(b).digest());
const cola = (s) => `; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${s}${process.env.VERCEL ? '; Secure' : ''}`;
const crear = (uid, version) => { const p = `${Math.floor(Date.now() / 1000) + DURA}.${version}.${Buffer.from(uid).toString('base64url')}`; return `${COOKIE}=${p}.${firma(p)}${cola(DURA)}`; };
const borrar = () => `${COOKIE}=${cola(0)}`;
function leer(req) {
  const c = String(req.headers.cookie || '').split(';').map((x) => x.trim()).find((x) => x.startsWith(COOKIE + '='));
  const [exp, version, uid, f] = c ? c.slice(COOKIE.length + 1).split('.') : [];
  if (!f || !igual(f, firma(`${exp}.${version}.${uid}`)) || Number(exp) <= Date.now() / 1000) return null;
  return { uid: Buffer.from(uid, 'base64url').toString(), version: Number(version) };
}
const claveTemporal = () => crypto.randomBytes(9).toString('base64url');
module.exports = { crear, borrar, leer, claveTemporal };
