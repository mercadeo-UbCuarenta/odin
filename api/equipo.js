// API de la aplicación. Una sola función: /api/equipo?accion=...
// Roles: admin (todo), servicio (pedidos, casos y reportes), consulta (solo reportes).
const db = require('./_lib/db'), S = require('./_lib/sesion'), R = require('./_lib/reglas');

class ErrorHttp extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const exigir = (c, status, msg) => { if (!c) throw new ErrorHttp(status, msg); };
const enviar = (res, status, obj, cookie) => {
  res.statusCode = status; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store');
  if (cookie) res.setHeader('Set-Cookie', cookie);
  res.end(JSON.stringify(obj));
};
async function cuerpo(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  let t = typeof req.body === 'string' ? req.body : '';
  if (!t) for await (const c of req) { t += c; exigir(t.length < 200000, 413, 'El envío es demasiado grande'); }
  try { const j = JSON.parse(t || '{}'); return j && typeof j === 'object' ? j : {}; } catch { throw new ErrorHttp(400, 'Envío inválido'); }
}
function mismoOrigen(req) { const o = req.headers.origin; if (!o) return true; try { return new URL(o).host === req.headers.host; } catch { return false; } }
const texto = (v, max, nombre) => { const t = String(v ?? '').trim(); exigir(!nombre || t, 400, `Falta ${nombre}`); exigir(t.length <= max, 400, `El texto supera ${max} caracteres`); return t; };
const de = (v, lista, nombre) => { exigir(lista.includes(v), 400, `${nombre} no es válido`); return v; };
const entero = (v) => { const n = Number(v); exigir(Number.isInteger(n) && n > 0, 400, 'Identificador inválido'); return n; };
const ROLES = ['admin', 'servicio', 'consulta'];
const publico = (p) => ({ user_id: p.user_id, nombre: p.nombre, correo: p.correo, rol: p.rol, activo: p.activo, debe_cambiar: p.debe_cambiar });

async function ajustes() { const l = await db.leer('ajustes', {}, 'clave'); const o = Object.fromEntries(l.map((x) => [x.clave, x.valor])); return { plazos: { ...R.PLAZOS, ...(o.plazos || {}) }, tiendas: o.tiendas || [] }; }
async function quien(req) {
  const s = S.leer(req); if (!s) return null;
  const [p] = await db.leer('perfiles', { user_id: `eq.${s.uid}` }, 'user_id');
  return p && p.activo && p.sesion === s.version ? p : null;
}
const claveValida = (c) => { exigir(typeof c === 'string' && c.length >= 10 && c.length <= 72, 400, 'La contraseña debe tener entre 10 y 72 caracteres'); return c; };
const uno = async (id) => { const [x] = await db.leer('casos', { id: `eq.${entero(id)}` }); exigir(x, 404, 'Ese caso ya no existe'); return x; };

const GET = {
  async datos(u) {
    const base = { yo: publico(u), hoy: R.hoy(), ...(await ajustes()), temas: R.TEMAS, canales: R.CANALES, etapas: R.ETAPAS, sin_fisica: R.SIN_FISICA, casos: [] };
    if (u.debe_cambiar) return { yo: base.yo };
    if (u.rol !== 'consulta') {
      const [a, r] = await Promise.all([db.leer('casos', { estado: 'neq.resuelto' }), db.leer('casos', { estado: 'eq.resuelto', resuelto_en: `gte.${new Date(Date.now() - 14 * 864e5).toISOString()}` })]);
      base.casos = [...a, ...r].map((x) => ({ ...x, urgente: x.estado !== 'resuelto' && R.urgente(x) }));
    }
    if (u.rol === 'admin') base.usuarios = (await db.leer('perfiles', {}, 'nombre')).map(publico);
    return base;
  },
  async historial(u, q) {
    exigir(u.rol !== 'consulta', 403, 'No tienes permiso para esta acción');
    const n = Object.fromEntries((await db.leer('perfiles', {}, 'nombre')).map((p) => [p.user_id, p.nombre]));
    return { movimientos: (await db.leer('movimientos', { caso_id: `eq.${entero(q.get('id'))}` }, 'id.desc')).map((m) => ({ texto: m.texto, creado_en: m.creado_en, quien: n[m.usuario] || 'Sistema' })) };
  },
  async reporte(u, q) {
    const f = (k) => { const v = q.get(k) || ''; exigir(/^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(Date.parse(v)), 400, 'Fecha inválida'); return v; };
    const desde = f('desde'), hasta = f('hasta'), n = (Date.parse(hasta) - Date.parse(desde)) / 864e5 + 1;
    exigir(n >= 1 && n <= 366, 400, 'El periodo debe ser de 1 a 366 días');
    const antes = R.mover(desde, -n), ini = `${antes}T05:00:00.000Z`, { plazos } = await ajustes();
    // Lo recibido desde el periodo anterior, lo resuelto en él aunque llegara antes, y los pedidos abiertos.
    const listas = await Promise.all([db.leer('casos', { recibido_en: `gte.${ini}` }), db.leer('casos', { resuelto_en: `gte.${ini}` }), db.leer('casos', { tipo: 'eq.pedido', estado: 'neq.resuelto' })]);
    const filas = [...new Map(listas.flat().map((x) => [x.id, x])).values()];
    return { actual: R.reporte(filas, desde, hasta, plazos), anterior: R.reporte(filas, antes, R.mover(desde, -1), plazos) };
  },
};
const servicio = (u) => exigir(u.rol !== 'consulta', 403, 'No tienes permiso para esta acción');
const admin = (u) => exigir(u.rol === 'admin', 403, 'Solo el administrador puede hacer esto');
async function asignar(u, b) {
  const x = await uno(b.id), { tiendas, plazos } = await ajustes();
  exigir(x.tipo === 'pedido' && ['Sin tienda', 'Sin guía'].includes(x.etapa) && x.estado !== 'resuelto', 409, `El pedido ${x.referencia} ya no se puede asignar`);
  const t = de(b.tienda, tiendas, 'La tienda');
  return db.gestionar(x.id, entero(b.version), { tienda: t, etapa: 'Sin guía', estado: 'pendiente', prioridad: 3, vence: R.sumarHabiles(R.hoy(), plazos.sin_guia), detalle: 'Tienda asignada. Falta la guía.', accion: 'Generar la guía.' }, [`Tienda asignada: ${t}`], u.user_id);
}
const POST = {
  async gestionar(u, b) {
    servicio(u); const x = await uno(b.id), c = {}, m = [], ahora = new Date().toISOString();
    const nota = texto(b.nota, 1000); if (nota) m.push(`Nota: ${nota}`);
    if (b.respuesta !== undefined) { const r = texto(b.respuesta, 4000); if (r !== (x.respuesta || '')) { c.respuesta = r; m.push('Respuesta editada'); } }
    if (b.respondido && !x.primera_respuesta_en) { c.primera_respuesta_en = ahora; m.push('Respondido al cliente'); }
    if (x.tipo !== 'pedido' && b.tienda && b.tienda !== x.tienda) { c.tienda = de(b.tienda, [...(await ajustes()).tiendas, ...R.SIN_FISICA], 'La tienda'); m.push(`Tienda: ${c.tienda}`); }
    if (b.estado && b.estado !== x.estado) {
      exigir(b.estado !== 'resuelto' || x.tipo === 'pedido' || c.tienda || x.tienda, 400, 'Elige la tienda del caso antes de cerrarlo');
      c.estado = de(b.estado, ['pendiente', 'gestion', 'resuelto'], 'El estado');
      const r = b.estado === 'resuelto'; c.resuelto_en = r ? ahora : null; c.resuelto_por = r ? u.user_id : null;
      m.push(r ? 'Resuelto' : b.estado === 'gestion' ? 'En gestión' : x.estado === 'resuelto' ? 'Reabierto' : 'Pendiente');
    }
    if (b.vence && b.vence !== x.vence) { exigir(/^\d{4}-\d\d-\d\d$/.test(b.vence) && !isNaN(Date.parse(b.vence)) && b.vence >= R.hoy(), 400, 'La fecha debe ser de hoy en adelante'); c.vence = b.vence; m.push(`Plazo movido al ${b.vence.split('-').reverse().join('/')}`); }
    exigir(m.length, 400, 'No hay cambios para guardar');
    return { caso: await db.gestionar(x.id, entero(b.version), c, m, u.user_id) };
  },
  async asignar(u, b) {
    servicio(u); exigir(Array.isArray(b.pedidos) && b.pedidos.length && b.pedidos.length <= 100, 400, 'No hay pedidos para asignar');
    let hechos = 0; const fallas = [];
    for (const p of b.pedidos) try { await asignar(u, p || {}); hechos++; } catch (e) { if (!(e instanceof db.Conflicto || e.status)) throw e; fallas.push(e.status ? e.message : 'Un pedido cambió mientras lo revisabas'); }
    exigir(hechos, 409, fallas[0]); return { hechos, fallas };
  },
  async caso(u, b) {
    servicio(u); const { plazos, tiendas } = await ajustes(), h = R.hoy(), tema = de(b.tema, R.TEMAS, 'El tema'), detalle = texto(b.detalle, 1000, 'contar qué pasa');
    const fila = { tipo: 'caso', quien: texto(b.quien, 80, 'el cliente'), canal: de(b.canal, R.CANALES, 'El canal'), tienda: b.tienda ? de(b.tienda, [...tiendas, ...R.SIN_FISICA], 'La tienda') : null, tema, detalle, accion: 'Revisar el caso y responder.', prioridad: b.urgente ? 1 : 2, vence: R.sumarHabiles(h, plazos.cliente), legal: R.limiteLegal(tema, h) };
    return { caso: await db.crearCaso(fila, 'Caso registrado', u.user_id) };
  },
  async plazos(u, b) {
    admin(u); const p = {};
    for (const k in R.PLAZOS) { const n = Number(b[k]); exigir(Number.isInteger(n) && n >= 1 && n <= (k === 'meta_minutos' ? 480 : 60), 400, 'Revisa los plazos: deben ser números enteros'); p[k] = n; }
    await db.cambiar('ajustes', { clave: 'eq.plazos' }, { valor: p }); return { plazos: p };
  },
  async usuario(u, b) {
    admin(u);
    if (!b.user_id) {
      const correo = texto(b.correo, 120, 'el correo').toLowerCase(); exigir(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo), 400, 'El correo no es válido');
      const nombre = texto(b.nombre, 60, 'el nombre'), rol = de(b.rol, ROLES, 'El rol'), clave = S.claveTemporal(), uid = await db.crearUsuario(correo, clave);
      exigir(uid, 409, 'Ese correo ya tiene usuario');
      try { await db.crear('perfiles', { user_id: uid, correo, nombre, rol, activo: true, debe_cambiar: true, sesion: 1 }); } catch (e) { await db.borrarUsuario(uid); throw e; }
      return { clave };
    }
    const [p] = await db.leer('perfiles', { user_id: `eq.${b.user_id}` }, 'user_id'); exigir(p, 404, 'Ese usuario no existe');
    exigir(p.user_id !== u.user_id, 400, 'No puedes cambiar tu propio rol ni tu acceso');
    const c = {};
    if (b.rol !== undefined) c.rol = de(b.rol, ROLES, 'El rol');
    if (b.activo !== undefined) { c.activo = !!b.activo; c.sesion = p.sesion + 1; }
    let clave; if (b.restablecer) { clave = S.claveTemporal(); await db.ponerClave(p.user_id, clave); c.debe_cambiar = true; c.sesion = p.sesion + 1; }
    exigir(Object.keys(c).length, 400, 'No hay cambios para guardar');
    await db.cambiar('perfiles', { user_id: `eq.${p.user_id}` }, c); return { clave };
  },
};
async function entrar(b) {
  const correo = texto(b.correo, 120, 'el correo').toLowerCase(), desde = new Date(Date.now() - 15 * 6e4).toISOString();
  exigir((await db.leer('intentos', { correo: `eq.${correo}`, creado_en: `gte.${desde}` })).length < 5, 429, 'Demasiados intentos. Espera 15 minutos o pide al administrador una contraseña nueva');
  await db.crear('intentos', { correo });   // se anota antes de probar, para que los intentos en paralelo también cuenten
  const uid = typeof b.clave === 'string' && b.clave ? await db.entrar(correo, b.clave) : null;
  const [p] = uid ? await db.leer('perfiles', { user_id: `eq.${uid}` }, 'user_id') : [];
  exigir(p && p.activo, 401, 'Correo o contraseña incorrectos');
  await db.borrar('intentos', { correo: `eq.${correo}` }); return p;
}
module.exports = async (req, res) => {
  try {
    const q = new URL(req.url, 'http://x').searchParams, a = q.get('accion') || '', tiene = (o) => Object.prototype.hasOwnProperty.call(o, a);
    if (req.method === 'POST') {
      exigir(mismoOrigen(req), 403, 'Origen no permitido');
      if (a === 'entrar') { const p = await entrar(await cuerpo(req)); return enviar(res, 200, { yo: publico(p) }, S.crear(p.user_id, p.sesion)); }
      if (a === 'salir') return enviar(res, 200, {}, S.borrar());
    }
    const u = await quien(req); exigir(u, 401, 'Vuelve a entrar');
    if (req.method === 'GET') { exigir(tiene(GET), 404, 'No existe'); exigir(!u.debe_cambiar || a === 'datos', 403, 'Primero cambia tu contraseña'); return enviar(res, 200, await GET[a](u, q)); }
    exigir(req.method === 'POST', 405, 'Método no permitido');
    const b = await cuerpo(req);
    if (a === 'clave') {
      exigir(typeof b.actual === 'string' && (await db.entrar(u.correo, b.actual)) === u.user_id, 400, 'La contraseña actual no coincide'); exigir(b.nueva !== b.actual, 400, 'La nueva contraseña debe ser distinta');
      await db.ponerClave(u.user_id, claveValida(b.nueva)); await db.cambiar('perfiles', { user_id: `eq.${u.user_id}` }, { debe_cambiar: false, sesion: u.sesion + 1 });
      return enviar(res, 200, {}, S.crear(u.user_id, u.sesion + 1));
    }
    exigir(!u.debe_cambiar, 403, 'Primero cambia tu contraseña'); exigir(tiene(POST), 404, 'No existe');
    return enviar(res, 200, await POST[a](u, b));
  } catch (e) {
    if (e instanceof db.Conflicto) return enviar(res, 409, { error: 'Otra persona cambió este caso. Ábrelo de nuevo para ver lo último' });
    if (e.status && e instanceof ErrorHttp) return enviar(res, e.status, { error: e.message });
    console.error(e.message, e.detalle || ''); return enviar(res, 500, { error: 'Algo falló. Intenta de nuevo' });
  }
};
