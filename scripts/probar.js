// Pruebas de reglas, ingreso, permisos y cambios. Usan una base temporal con datos ficticios.
const test = require('node:test'), ok = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path');
delete process.env.SUPABASE_URL; delete process.env.VERCEL;
process.env.SESSION_SECRET = 'x'.repeat(40); process.env.LOCAL_CLAVE = 'clave-de-prueba'; process.env.LOCAL_DB = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'equipo-')), 'db.json');
const R = require('../api/_lib/reglas'), srv = require('./servidor'); let url;
test.before(() => new Promise((r) => srv.listen(0, () => { url = `http://localhost:${srv.address().port}`; r(); }))); test.after(() => srv.close());
const pide = async (accion, cookie, body, extra = {}) => { const r = await fetch(`${url}/api/equipo?accion=${accion}`, { method: body ? 'POST' : 'GET', headers: { ...(cookie ? { cookie } : {}), ...extra }, body: body && JSON.stringify(body) }); return { s: r.status, j: await r.json(), c: (r.headers.get('set-cookie') || '').split(';')[0], sc: r.headers.get('set-cookie') || '' }; };
const entra = async (n, clave = 'clave-de-prueba') => (await pide('entrar', '', { correo: n.includes('@') ? n : `${n}@demo.local`, clave })).c;

test('festivos de Colombia 2026 y 2027', () => {
  for (const f of ['2026-01-12', '2026-03-23', '2026-04-02', '2026-04-03', '2026-05-18', '2026-06-08', '2026-06-15', '2026-06-29', '2026-12-08', '2027-01-01', '2027-01-11', '2027-03-22', '2027-03-25', '2027-03-26', '2027-05-10', '2027-05-31', '2027-06-07', '2027-07-05', '2027-10-18', '2027-11-01', '2027-11-15']) ok.ok(R.esFestivo(f), f);
  ok.ok(!R.esFestivo('2027-01-06')); ok.equal(R.sumarHabiles('2026-12-31', 1), '2027-01-04');
});
test('minutos de respuesta solo en horario de atención', () => {
  ok.equal(R.minutosAtencion('2026-12-30T22:50:00Z', '2026-12-31T14:05:00Z'), 15);        // 5:50 p. m. a 9:05 a. m.
  ok.equal(R.minutosAtencion('2027-01-02T16:50:00Z', '2027-01-04T14:10:00Z'), 20);        // sábado 11:50 a lunes 9:10
  ok.equal(R.minutosAtencion('2027-01-01T15:00:00Z', '2027-01-01T18:00:00Z'), 0);         // festivo
});
test('límites legales', () => { ok.equal(R.limiteLegal('Retracto', '2026-12-30'), '2027-01-14'); ok.equal(R.limiteLegal('Garantía', '2026-12-30'), '2027-01-22'); ok.equal(R.limiteLegal('Disponibilidad', '2026-12-30'), null); });
test('ingreso y sesión', async () => {
  ok.equal((await pide('datos')).s, 401); ok.equal((await pide('entrar', '', { correo: 'ericka@demo.local', clave: 'mala' })).s, 401);
  const r = await pide('entrar', '', { correo: 'ERICKA@demo.local', clave: 'clave-de-prueba' }); ok.equal(r.s, 200); ok.match(r.sc, /HttpOnly; SameSite=Strict/); ok.ok(!JSON.stringify(r.j).includes('sesion'));
  ok.equal((await pide('datos', r.c.slice(0, -2) + 'xx')).s, 401); ok.equal((await pide('gestionar', r.c, {}, { origin: 'https://otro.com' })).s, 403);
});
test('bloquea tras 5 intentos fallidos, aun con la clave correcta', async () => { for (let i = 0; i < 5; i++) ok.equal((await pide('entrar', '', { correo: 'nadie@demo.local', clave: 'x' })).s, 401); ok.equal((await pide('entrar', '', { correo: 'nadie@demo.local', clave: 'x' })).s, 429); });
test('permisos por rol', async () => {
  const e = await entra('ericka'), c = await entra('consulta'), a = await entra('sebastian');
  for (const [accion, b] of [['plazos', R.PLAZOS], ['usuario', { correo: 'z@z.co', nombre: 'Z', rol: 'admin' }], ['usuario', { user_id: 'local-b', rol: 'admin' }]]) { ok.equal((await pide(accion, e, b)).s, 403); ok.equal((await pide(accion, c, b)).s, 403); }
  const d = (await pide('datos', c)).j; ok.equal(d.casos.length, 0); ok.equal(d.usuarios, undefined);
  for (const [x, b] of [['gestionar', { id: 1, version: 1, estado: 'resuelto' }], ['asignar', { pedidos: [{ id: 2, version: 1, tienda: 'Tienda Norte' }] }], ['caso', { quien: 'x' }]]) ok.equal((await pide(x, c, b)).s, 403);
  ok.equal((await pide('historial&id=1', c)).s, 403); ok.equal((await pide('reporte&desde=2026-12-01&hasta=2026-12-07', c)).s, 200);
  ok.equal((await pide('datos', e)).j.usuarios, undefined); ok.equal((await pide('datos', a)).j.usuarios.length, 3); ok.equal((await pide('constructor', a, {})).s, 404); ok.equal((await pide('usuario', a, { user_id: 'local-a', rol: 'consulta' })).s, 400);
});
test('gestionar guarda historial y evita pisar cambios de otra persona', async () => {
  const e = await entra('ericka'), a = await entra('sebastian'), x = (await pide('datos', e)).j.casos.find((y) => y.quien === 'Laura Méndez');
  ok.ok(x.urgente); const r = await pide('gestionar', e, { id: x.id, version: x.version, estado: 'resuelto', respondido: true, nota: 'Hablé con la tienda', rol: 'admin' });
  ok.equal(r.s, 200); ok.equal(r.j.caso.version, 2); ok.ok(r.j.caso.resuelto_en && r.j.caso.primera_respuesta_en); ok.equal(r.j.caso.rol, undefined);
  ok.equal((await pide('gestionar', a, { id: x.id, version: 1, nota: 'tarde' })).s, 409);
  const h = (await pide(`historial&id=${x.id}`, a)).j.movimientos; ok.deepEqual(h.map((m) => [m.texto, m.quien]), [['Resuelto', 'Ericka'], ['Respondido al cliente', 'Ericka'], ['Nota: Hablé con la tienda', 'Ericka']]);
  ok.equal((await pide('gestionar', e, { id: x.id, version: 2, estado: 'pendiente' })).j.caso.resuelto_en, null); ok.equal((await pide('gestionar', e, { id: x.id, version: 3 })).s, 400);
});
test('cerrar un caso exige la tienda, y un pedido no', async () => {
  const e = await entra('ericka'), x = (await pide('datos', e)).j.casos.find((y) => y.quien === 'Camilo Duarte'), b = { id: x.id, version: x.version, estado: 'resuelto' }; ok.equal(x.tienda, null);
  const n = await pide('gestionar', e, b); ok.equal(n.s, 400); ok.match(n.j.error, /tienda/); ok.equal((await pide('gestionar', e, { ...b, tienda: 'Inventada' })).s, 400);
  const g = await pide('gestionar', e, { ...b, estado: 'gestion' }); ok.equal(g.s, 200);
  const r = await pide('gestionar', e, { ...b, version: 2, tienda: 'Tienda en línea' }); ok.equal(r.s, 200); ok.equal(r.j.caso.tienda, 'Tienda en línea'); ok.equal(r.j.caso.estado, 'resuelto');
  const p = (await pide('datos', e)).j.casos.find((y) => y.etapa === 'Sin tienda'); ok.equal((await pide('gestionar', e, { id: p.id, version: p.version, tienda: 'Tienda Norte', nota: 'x' })).j.caso.tienda, null);
});
test('asignar pedidos', async () => {
  const e = await entra('ericka'), l = (await pide('datos', e)).j.casos.filter((x) => x.etapa === 'Sin tienda'); ok.equal(l.length, 3);
  ok.equal((await pide('asignar', e, { pedidos: [{ id: l[0].id, version: 1, tienda: 'Inventada' }] })).s, 409);
  const r = await pide('asignar', e, { pedidos: [...l.map((x) => ({ id: x.id, version: x.version, tienda: x.sugerida })), { id: l[0].id, version: 1, tienda: 'Tienda Norte' }] }); ok.equal(r.j.hechos, 3); ok.equal(r.j.fallas.length, 1);
  ok.equal((await pide('datos', e)).j.casos.filter((x) => x.etapa === 'Sin tienda').length, 0);
});
test('registrar un caso calcula plazo y límite legal', async () => {
  const e = await entra('ericka'), b = { quien: '<b>Ana', canal: 'Llamada', tema: 'Retracto', detalle: 'Quiere devolver' }, r = await pide('caso', e, b);
  ok.equal(r.j.caso.legal, R.mover(R.hoy(), 15)); ok.equal(r.j.caso.vence, R.sumarHabiles(R.hoy(), 1)); ok.equal((await pide('caso', e, { ...b, quien: '' })).s, 400); ok.equal((await pide('caso', e, { ...b, tema: 'Otro tema' })).s, 400);
});
test('usuario nuevo: clave temporal, cambio obligatorio y cierre de sesiones', async () => {
  const a = await entra('sebastian'), n = await pide('usuario', a, { correo: 'Nueva@demo.local', nombre: 'Nueva', rol: 'servicio' }); ok.equal(n.s, 200); ok.ok(n.j.clave.length >= 12); ok.equal((await pide('usuario', a, { correo: 'nueva@demo.local', nombre: 'Otra', rol: 'servicio' })).s, 409);
  const s = await entra('nueva', n.j.clave), d = (await pide('datos', s)).j; ok.ok(d.yo.debe_cambiar); ok.equal(d.casos, undefined); ok.equal((await pide('reporte&desde=2026-12-01&hasta=2026-12-07', s)).s, 403); ok.equal((await pide('caso', s, {})).s, 403);
  ok.equal((await pide('clave', s, { actual: n.j.clave, nueva: 'corta' })).s, 400); const r = await pide('clave', s, { actual: n.j.clave, nueva: 'una-clave-larga' }); ok.equal(r.s, 200); ok.equal((await pide('datos', s)).s, 401); ok.equal((await pide('datos', r.c)).j.casos.length > 0, true);
  const uid = (await pide('datos', a)).j.usuarios.find((u) => u.nombre === 'Nueva').user_id; await pide('usuario', a, { user_id: uid, activo: false }); ok.equal((await pide('datos', r.c)).s, 401); ok.equal((await pide('entrar', '', { correo: 'nueva@demo.local', clave: 'una-clave-larga' })).s, 401);
});
test('reporte: cifras del periodo y del anterior', () => {
  const c = (x) => ({ tipo: 'caso', tema: 'Garantía', canal: 'Correo', estado: 'resuelto', recibido_en: '2026-12-29T15:00:00Z', primera_respuesta_en: '2026-12-29T15:10:00Z', resuelto_en: '2026-12-29T16:00:00Z', ...x });
  const r = R.reporte([c(), c({ primera_respuesta_en: '2026-12-29T15:30:00Z' }), c({ estado: 'pendiente', primera_respuesta_en: null, resuelto_en: null }), c({ recibido_en: '2026-12-10T15:00:00Z' }), { tipo: 'pedido', estado: 'pendiente', vence: '2026-12-29', tienda: 'T' }], '2026-12-28', '2026-12-30', R.PLAZOS, '2026-12-30');
  ok.deepEqual([r.recibidos, r.recibidos_resueltos, r.resueltos, r.respuesta_min, r.en_meta, r.con_respuesta, r.retrasados_por_tienda[0].n], [3, 2, 3, 20, 1, 2, 1]);
});
test('no sirve archivos internos', async () => { for (const f of ['/.env.local', '/data/.local-db.json', '/api/_lib/db.js', '/..%2f.env']) ok.equal((await fetch(url + f)).status, 404); });
