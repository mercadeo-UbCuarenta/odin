// Reglas de tiempo del área. Todas las fechas son de Bogotá (UTC-5, sin horario de verano).
const DIA = 864e5, BOG = 5 * 36e5;
const aBogota = (t) => new Date(new Date(t).getTime() - BOG);      // sus campos UTC son la hora de Bogotá
const fechaDe = (t) => aBogota(t).toISOString().slice(0, 10);
const hoy = (ahora = Date.now()) => fechaDe(ahora);
const mover = (f, n) => new Date(Date.parse(f + 'T00:00:00Z') + n * DIA).toISOString().slice(0, 10);
const diaSemana = (f) => new Date(f + 'T00:00:00Z').getUTCDay();

// Festivos de Colombia: fijos, trasladados al lunes (Ley 51 de 1983) y los que dependen de la Pascua.
const memo = {};
function festivos(a) {
  if (memo[a]) return memo[a];
  const g = a % 19, c = Math.floor(a / 100), d = Math.floor(c / 4), e = c % 4, f = Math.floor((c + 8) / 25), h = (19 * g + c - d - Math.floor((c - f + 1) / 3) + 15) % 30;
  const i = Math.floor((a % 100) / 4), k = a % 4, l = (32 + 2 * e + 2 * i - h - ((a % 100) % 4)) % 7, m = Math.floor((g + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114, pascua = `${a}-${String(Math.floor(n / 31)).padStart(2, '0')}-${String((n % 31) + 1).padStart(2, '0')}`;
  const lunes = (x) => mover(x, (8 - diaSemana(x)) % 7);
  return (memo[a] = new Set([
    ...['01-01', '05-01', '07-20', '08-07', '12-08', '12-25'].map((x) => `${a}-${x}`),
    ...['01-06', '03-19', '06-29', '08-15', '10-12', '11-01', '11-11'].map((x) => lunes(`${a}-${x}`)),
    ...[-3, -2, 43, 64, 71].map((x) => mover(pascua, x)),
  ]));
}
const esFestivo = (f) => festivos(+f.slice(0, 4)).has(f);
const habil = (f) => ![0, 6].includes(diaSemana(f)) && !esFestivo(f);
function sumarHabiles(f, n) { while (n > 0) { f = mover(f, 1); if (habil(f)) n--; } return f; }

// Minutos dentro del horario de atención: lunes a viernes de 9 a. m. a 6 p. m. y sábados de 9 a. m. a 12 m.
const HORARIO = { semana: [9, 18], sabado: [9, 12] };
function minutosAtencion(desde, hasta, horario = HORARIO) {
  const a = aBogota(desde).getTime(), b = aBogota(hasta).getTime();
  let total = 0;
  if (!(b > a) || b - a > 400 * DIA) return 0;
  for (let f = new Date(a).toISOString().slice(0, 10); Date.parse(f + 'T00:00:00Z') < b; f = mover(f, 1)) {
    const s = diaSemana(f), t = s === 6 ? horario.sabado : horario.semana;
    if (s === 0 || esFestivo(f) || !t) continue;
    const base = Date.parse(f + 'T00:00:00Z');
    total += Math.max(0, Math.min(b, base + t[1] * 36e5) - Math.max(a, base + t[0] * 36e5));
  }
  return Math.round(total / 6e4);
}

const TEMAS = ['Garantía', 'Cambio de talla', 'Cambio de referencia', 'Retracto', 'Estado de pedido', 'Facturación', 'Disponibilidad', 'Reseña', 'Otro'];
const CANALES = ['Tienda física', 'Llamada', 'WhatsApp', 'Correo', 'Redes sociales', 'Google', 'Tienda en línea'];
const ETAPAS = ['Sin tienda', 'Sin guía', 'Sin recoger', 'En ruta', 'Entregado'];
// Un caso puede no ser de una tienda física. Los pedidos sí llevan siempre una tienda que despacha.
const SIN_FISICA = ['Tienda en línea', 'No aplica'];
// Límite legal: reclamos, 15 días hábiles (Ley 1480 de 2011); dinero de un retracto, 15 días calendario (Ley 2439 de 2024).
function limiteLegal(tema, f) {
  if (tema === 'Retracto') return mover(f, 15);
  return /^(Garantía|Cambio)/.test(tema || '') ? sumarHabiles(f, 15) : null;
}
const urgente = (x, h = hoy()) => x.prioridad === 1 || !!(x.legal && x.legal <= sumarHabiles(h, 3));
const PLAZOS = { cliente: 1, tienda: 2, sin_tienda: 1, sin_guia: 1, sin_recoger: 1, ruta_bogota: 3, ruta_resto: 6, meta_minutos: 15 };

const mediana = (l) => { if (!l.length) return null; const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };
// Reporte de un periodo [desde, hasta], ambos incluidos.
function reporte(filas, desde, hasta, plazos = PLAZOS, h = hoy()) {
  const dentro = (t) => { const f = t && fechaDe(t); return !!f && f >= desde && f <= hasta; };
  const casos = filas.filter((x) => x.tipo !== 'pedido'), rec = casos.filter((x) => dentro(x.recibido_en));
  const min = rec.filter((x) => x.primera_respuesta_en).map((x) => minutosAtencion(x.recibido_en, x.primera_respuesta_en));
  const contar = (l, k) => { const o = {}; for (const x of l) { const v = x[k] || 'Sin dato'; o[v] = (o[v] || 0) + 1; } return Object.entries(o).map(([nombre, n]) => ({ nombre, n })).sort((a, b) => b.n - a.n || a.nombre.localeCompare(b.nombre)); };
  const est = rec.filter((x) => x.estrellas), tardes = filas.filter((x) => x.tipo === 'pedido' && x.estado !== 'resuelto' && x.vence < h);
  return {
    desde, hasta, recibidos: rec.length, recibidos_resueltos: rec.filter((x) => x.estado === 'resuelto').length,
    resueltos: casos.filter((x) => x.estado === 'resuelto' && dentro(x.resuelto_en)).length,
    respuesta_min: mediana(min), con_respuesta: min.length, en_meta: min.filter((m) => m <= plazos.meta_minutos).length, meta: plazos.meta_minutos,
    estrellas: est.length ? +(est.reduce((s, x) => s + x.estrellas, 0) / est.length).toFixed(1) : null, resenas: est.length,
    por_tema: contar(rec, 'tema'), por_canal: contar(rec, 'canal'), por_tienda: contar(rec.map((x) => ({ tienda: x.tienda || 'Por definir' })), 'tienda'), retrasados_por_tienda: contar(tardes.map((x) => ({ tienda: x.tienda || 'Sin tienda asignada' })), 'tienda'),
  };
}
module.exports = { hoy, fechaDe, mover, habil, esFestivo, sumarHabiles, minutosAtencion, limiteLegal, urgente, reporte, PLAZOS, TEMAS, CANALES, ETAPAS, SIN_FISICA };
