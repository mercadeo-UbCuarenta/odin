// Datos FICTICIOS para probar. En local se cargan solos.
// Para un proyecto de prueba en Supabase: node scripts/semilla.js > datos-demo.sql y pegar el resultado en el SQL Editor.
const R = require('../api/_lib/reglas');
const TIENDAS = ['Tienda Norte', 'Tienda Centro', 'Tienda Occidente', 'Outlet Sur', 'Bodega virtual'];
const menos = (f, n) => { while (n > 0) { f = R.mover(f, -1); if (R.habil(f)) n--; } return f; };
function casos(h = R.hoy()) {
  const d = (n) => (n < 0 ? menos(h, -n) : R.sumarHabiles(h, n)), ts = (n, hora = 15) => `${d(n)}T${hora}:00:00.000Z`;
  const base = { clave: null, referencia: null, tienda: null, etapa: null, tema: null, accion: null, respuesta: null, sugerida: null, motivo_sugerencia: null, estrellas: null, prioridad: 2, estado: 'pendiente', legal: null, primera_respuesta_en: null, resuelto_en: null };
  const P = (n, quien, etapa, tienda, v, prioridad, detalle, accion, s) => ({ ...base, tipo: 'pedido', referencia: '#' + n, quien, canal: 'Tienda en línea', etapa, tienda, vence: d(v), prioridad, detalle, accion, sugerida: s ? s[0] : null, motivo_sugerencia: s ? s[1] : null, recibido_en: ts(v - 1) });
  const C = (tipo, quien, canal, tienda, tema, v, prioridad, detalle, accion, respuesta, legal, estrellas) => ({ ...base, tipo, quien, canal, tienda, tema, vence: d(v), prioridad, detalle, accion, respuesta: respuesta || null, legal: legal == null ? null : d(legal), estrellas: estrellas || null, recibido_en: ts(v - 1) });
  const l = [
    C('caso', 'Laura Méndez', 'Correo', 'Outlet Sur', 'Garantía', -1, 1, 'Pantalón con costura abierta tras un lavado. Envió fotos y factura.', 'Confirmar con la tienda si aprueba la garantía y responderle.', 'Hola, Laura. Recibimos las fotos y la factura de su pantalón. Ya pedimos el concepto a la tienda y le escribiremos por este medio con la respuesta. Gracias por su paciencia.', 2),
    P(20418, 'Andrés Pardo', 'Sin tienda', null, -1, 1, 'Pagado hace 2 días hábiles y nadie lo ha alistado. Lleva 3 prendas.', 'Aprobar la tienda sugerida.', ['Tienda Centro', 'Tiene las 3 prendas: sale con una sola guía.']),
    C('chat', 'Paula Rincón', 'WhatsApp', null, 'Estado de pedido', 0, 2, 'Pregunta dónde va su pedido #20397.', 'Enviarle el estado de la guía.', 'Hola, Paula. Su pedido #20397 ya está en ruta con la transportadora. Le comparto la guía para que pueda seguirlo: [NÚMERO DE GUÍA].'),
    C('caso', 'Camilo Duarte', 'Correo', null, 'Retracto', 0, 2, 'Devolvió dos camisetas y pide el dinero. La bodega ya las recibió.', 'Pedir el reembolso a Contabilidad y avisarle.', 'Hola, Camilo. Recibimos sus dos camisetas y ya iniciamos la gestión de su reembolso. Le confirmaremos por este correo cuando quede realizado.', 3),
    P(20421, 'Natalia Vélez', 'Sin tienda', null, 0, 2, 'Pago aprobado. Lleva 2 prendas.', 'Aprobar la tienda sugerida.', ['Bodega virtual', 'Tiene las 2 prendas y más saldo que las demás.']),
    P(20423, 'Jorge Salas', 'Sin tienda', null, 0, 2, 'Pago aprobado. Lleva 1 prenda.', 'Aprobar la tienda sugerida.', ['Tienda Norte', 'Evita vender la última unidad de Tienda Centro.']),
    P(20402, 'Mónica Prieto', 'Sin recoger', 'Tienda Occidente', -1, 2, 'La guía se generó hace 2 días hábiles y la transportadora no ha pasado.', 'Llamar a la tienda y pedir nueva recolección.'),
    C('resena', 'Sergio Luna', 'Google', 'Tienda Norte', 'Reseña', 0, 2, '"Buena ropa, pero me tocó esperar mucho en la caja".', 'Publicar la respuesta en Google.', 'Hola, Sergio. Gracias por contarnos su experiencia. Lamentamos la espera en la caja y ya compartimos su comentario con el equipo de la tienda.', null, 2),
    C('caso', 'Equipo Tienda Centro', 'Correo', 'Tienda Centro', 'Cambio de talla', 0, 3, 'Piden autorización para un cambio 4 días después del plazo.', 'Revisar la factura y autorizar o negar.', 'Hola, equipo. Para este cambio necesitamos la foto de la factura y de la prenda con etiquetas. Con eso les confirmamos.', 12),
    C('chat', 'Diana Ospina', 'Redes sociales', null, 'Disponibilidad', 0, 2, 'Quiere saber si hay talla 30 del jean recto azul.', 'Verificar inventario y enviarle el enlace.', 'Hola, Diana. Sí, tenemos ese jean. Le comparto el enlace para comprarlo: [ENLACE DEL PRODUCTO].'),
    P(20411, 'Felipe Rueda', 'Sin guía', 'Tienda Norte', 1, 3, 'La tienda ya confirmó las prendas.', 'Generar la guía.'),
    P(20409, 'Carolina Mejía', 'Sin guía', 'Outlet Sur', 1, 3, 'La tienda ya confirmó las prendas.', 'Generar la guía.'),
    P(20397, 'Paula Rincón', 'En ruta', 'Bodega virtual', 3, 3, 'En ruta desde ayer, dentro del plazo.', 'Sin acción por ahora.'),
    P(20399, 'Ricardo Peña', 'En ruta', 'Tienda Centro', 2, 3, 'En ruta hacia otra ciudad, dentro del plazo.', 'Sin acción por ahora.'),
    C('caso', 'Óscar Niño', 'Tienda física', 'Outlet Sur', 'Garantía', 3, 3, 'La prenda está en revisión de la marca.', 'Esperar el concepto de la marca.', '', 11),
  ];
  // Historia de 8 semanas para los reportes, siempre la misma.
  let z = 7; const r = () => (z = (z * 16807) % 2147483647) / 2147483647, T = ['Garantía', 'Cambio de talla', 'Retracto', 'Estado de pedido', 'Reseña'];
  for (let i = 1; i <= 56; i++) {
    const f = R.mover(h, -i); if (!R.habil(f)) continue;
    for (let k = 0; k < 5 + Math.floor(r() * 4); k++) {
      const tema = T[Math.floor(r() * 5)], res = tema === 'Reseña', ini = Date.parse(`${f}T14:00:00Z`) + Math.floor(r() * 400) * 6e4, min = Math.round(4 + r() * (16 + i / 2));
      const c = C(res ? 'resena' : tema === 'Estado de pedido' ? 'chat' : 'caso', `Cliente de ejemplo ${i}-${k + 1}`, res ? 'Google' : r() < 0.5 ? 'WhatsApp' : 'Correo', TIENDAS[Math.floor(r() * 5)], tema, 0, 2, 'Caso de ejemplo ya cerrado.', null, '', null, res ? 2 + Math.floor(r() * 4) : null);
      l.push({ ...c, vence: f, recibido_en: new Date(ini).toISOString(), primera_respuesta_en: new Date(ini + min * 6e4).toISOString(), estado: 'resuelto', resuelto_en: new Date(ini + (min + 60) * 6e4).toISOString() });
    }
  }
  return l;
}
function base(hash) {
  const clave = process.env.LOCAL_CLAVE; if (!clave) throw new Error('Falta LOCAL_CLAVE en .env.local');
  const us = [['a', 'sebastian@demo.local', 'Sebastian', 'admin'], ['b', 'ericka@demo.local', 'Ericka', 'servicio'], ['c', 'consulta@demo.local', 'Consulta', 'consulta']];
  const ahora = new Date().toISOString(), cs = casos().map((x, i) => ({ id: i + 1, ...x, resuelto_por: null, version: 1, actualizado_en: ahora }));
  return { seq: cs.length, casos: cs, movimientos: [], intentos: [], ajustes: [{ clave: 'plazos', valor: R.PLAZOS }, { clave: 'tiendas', valor: TIENDAS }],
    claves: us.map(([k, correo]) => ({ uid: 'local-' + k, correo, hash: hash(clave) })), perfiles: us.map(([k, correo, nombre, rol]) => ({ user_id: 'local-' + k, correo, nombre, rol, activo: true, debe_cambiar: false, sesion: 1 })) };
}
module.exports = { base, casos };
if (require.main === module) {
  const l = casos(), c = Object.keys(l[0]), v = (x) => (x == null ? 'null' : typeof x === 'number' ? x : `'${String(x).replace(/'/g, "''")}'`);
  console.log(`-- Datos FICTICIOS. No ejecutar en la base que use datos reales.\ninsert into public.casos (${c.join(', ')}) values\n${l.map((x) => `(${c.map((k) => v(x[k])).join(', ')})`).join(',\n')};`);
}
