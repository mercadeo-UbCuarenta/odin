'use strict';
const $ = (s) => document.querySelector(s), esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
let D = null, vista = 'dia', etapa = 'Sin tienda', per = 'sem', rep = null, abierto = null;
const fil = { tipo: '', q: '', ver: 'abiertos' }, elige = {};
const TIPO = { pedido: 'Pedido', caso: 'Caso', chat: 'Chat', resena: 'Reseña' }, ROL = { admin: 'Administrador', servicio: 'Servicio al Cliente', consulta: 'Solo consulta' };
const f = (s) => String(s || '').slice(0, 10).split('-').reverse().join('/'), hora = (t) => new Date(t).toLocaleString('es-CO', { timeZone: 'America/Bogota', day: '2-digit', month: '2-digit', hour: 'numeric', minute: '2-digit' });
const mover = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10), diaBog = (t) => new Date(Date.parse(t) - 5 * 36e5).toISOString().slice(0, 10);

async function api(accion, cuerpo) {
  let r, j;
  try { r = await fetch('/api/equipo?accion=' + accion, cuerpo ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) } : {}); j = await r.json(); } catch { throw new Error('No hay conexión. Revisa tu internet e intenta de nuevo'); }
  if (r.status === 401 && accion !== 'entrar') { D = null; rep = null; $('#dg').close(); pinta(); }
  if (!r.ok) throw Object.assign(new Error(j.error || 'Algo falló'), { status: r.status });
  return j;
}
let tm; const aviso = (t) => { const e = $('#tst'); e.textContent = t; e.hidden = false; clearTimeout(tm); tm = setTimeout(() => (e.hidden = true), 6000); };
async function cargar() { D = await api('datos'); if (D.yo.rol === 'consulta') vista = 'rep'; if (vista === 'rep' && !D.yo.debe_cambiar) await cargarReporte(); pinta(); }
async function cargarReporte() { rep = await api(`reporte&desde=${mover(D.hoy, per === 'sem' ? -6 : -27)}&hasta=${D.hoy}`); }

const abiertos = () => D.casos.filter((x) => x.estado !== 'resuelto');
const orden = (a, b) => b.urgente - a.urgente || a.prioridad - b.prioridad || a.vence.localeCompare(b.vence) || a.id - b.id;
const hoy = () => abiertos().filter((x) => x.vence <= D.hoy || x.urgente).sort(orden);
const sugeridos = () => abiertos().filter((x) => x.etapa === 'Sin tienda' && x.sugerida);
const plazo = (x) => (x.estado === 'resuelto' ? '<span class="mu">Resuelto</span>' : x.vence < D.hoy ? `<span class="rj">Venció ${f(x.vence).slice(0, 5)}</span>` : x.vence === D.hoy ? '<b>Hoy</b>' : `<span class="mu">${f(x.vence).slice(0, 5)}</span>`);
const fila = (x) => { const g = x.estado === 'gestion'; return `<button class="it" type="button" data-id="${x.id}"><span class="tg ${g ? 'g' : x.urgente ? 'u' : ''}">${g ? 'En gestión' : x.urgente ? 'Urgente' : TIPO[x.tipo]}</span><span class="tx"><b>${esc(x.quien)} · ${esc(x.tipo === 'pedido' ? 'Pedido ' + x.referencia : x.estrellas ? `Reseña de ${x.estrellas} ${x.estrellas === 1 ? 'estrella' : 'estrellas'}` : x.tema)}</b><span class="d mu">${esc(x.detalle)}</span></span><span>${plazo(x)}</span></button>`; };
const lista = (a, vacio) => `<div class="lst">${a.map(fila).join('') || `<div class="vac"><h3>${vacio}</h3></div>`}</div>`;
const op = (l, v) => l.map((x) => { const [k, t] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(t)}</option>`; }).join('');
const barras = (l, vacio) => l.map((x) => `<div class="br"><span>${esc(x.nombre)}</span><span class="t"><i data-w="${(100 * x.n) / l[0].n}"></i></span><span>${x.n}</span></div>`).join('') || `<p class="mu">${vacio}</p>`;
const casosFiltrados = () => { const q = fil.q.toLowerCase(); return D.casos.filter((x) => x.tipo !== 'pedido' && (!fil.tipo || x.tipo === fil.tipo) && (fil.ver === 'todos' || (fil.ver === 'resueltos') === (x.estado === 'resuelto')) && (!q || [x.quien, x.tema, x.tienda, x.detalle].join(' ').toLowerCase().includes(q))).sort(orden); };
const pct = (a, b) => (b ? Math.round((100 * a) / b) + '%' : 'Sin dato');

const NAV = [['dia', 'Mi día'], ['ped', 'Pedidos'], ['cas', 'Casos y reseñas'], ['rep', 'Reportes'], ['adm', 'Administración']];
const V = {
  dia() {
    const a = hoy(), s = sugeridos(), r = a.filter((x) => !s.includes(x)), u = a.filter((x) => x.urgente).length, h = D.casos.filter((x) => x.resuelto_en && diaBog(x.resuelto_en) === D.hoy).length;
    return `<div class="hd"><div><h1>Hola, ${esc(D.yo.nombre)}</h1><p class="mu">Lo más urgente va primero.</p></div><button class="b on" type="button" data-a="nuevo">Registrar caso</button></div>
<div class="dia"><div class="num"><strong>${a.length}</strong><p>por atender hoy, ${u} ${u === 1 ? 'urgente' : 'urgentes'}</p><div class="m"><i data-w="${h + a.length ? (100 * h) / (h + a.length) : 0}"></i></div><p>${h} ${h === 1 ? 'resuelto' : 'resueltos'} hoy</p></div>
<div class="col">${s.length ? `<div class="aviso"><p><b>${s.length === 1 ? 'Hay 1 pedido con tienda sugerida.' : `Hay ${s.length} pedidos con tienda sugerida.`}</b> Revísalos y apruébalos juntos.</p><button class="b red" type="button" data-a="revisar">Revisar</button></div>` : ''}${lista(r, 'No queda nada más para hoy.')}</div></div>`;
  },
  ped() {
    const p = D.casos.filter((x) => x.tipo === 'pedido' && (x.estado !== 'resuelto' || x.etapa === 'Entregado')), a = p.filter((x) => x.etapa === etapa).sort(orden), s = sugeridos();
    return `<div class="hd"><div><h1>Pedidos</h1><p class="mu">Elige una etapa para ver sus pedidos.</p></div>${etapa === 'Sin tienda' && s.length ? `<button class="b red" type="button" data-a="asignar">Asignar ${s.length === 1 ? 'el pedido' : `los ${s.length} pedidos`}</button>` : ''}</div>
<div class="etp" role="group" aria-label="Etapa del pedido">${D.etapas.map((e) => `<button type="button" data-et="${e}" aria-pressed="${e === etapa}"><strong>${p.filter((x) => x.etapa === e).length}</strong><span>${e}</span></button>`).join('')}</div>
${etapa === 'Sin tienda' && s.length ? `<div class="pn"><table class="stack"><thead><tr><th>Pedido</th><th>Cliente</th><th>Tienda</th><th>Por qué se sugiere</th><th></th></tr></thead><tbody>${s.map((x) => `<tr><td data-l="Pedido"><b>${esc(x.referencia)}</b></td><td data-l="Cliente">${esc(x.quien)}</td><td data-l="Tienda"><select class="in" data-el="${x.id}" aria-label="Tienda para ${esc(x.referencia)}">${op(D.tiendas, elige[x.id] || x.sugerida)}</select></td><td data-l="Por qué" class="mu">${esc(x.motivo_sugerencia)}</td><td data-l=""><button class="b" type="button" data-id="${x.id}">Ver</button></td></tr>`).join('')}</tbody></table></div>${a.length > s.length ? lista(a.filter((x) => !x.sugerida), '') : ''}` : lista(a, 'No hay pedidos en esta etapa.')}`;
  },
  cas: () => `<div class="hd"><div><h1>Casos y reseñas</h1><p class="mu">Se ven los abiertos y los resueltos de los últimos 14 días.</p></div><button class="b on" type="button" data-a="nuevo">Registrar caso</button></div>
<div class="row"><input class="in f2" type="search" id="q" value="${esc(fil.q)}" placeholder="Buscar cliente, tienda o tema" aria-label="Buscar"><select class="in f1" id="fk" aria-label="Tipo">${op([['', 'Todo tipo'], ['caso', 'Casos'], ['chat', 'Chats'], ['resena', 'Reseñas']], fil.tipo)}</select><select class="in f1" id="fv" aria-label="Estado">${op([['abiertos', 'Abiertos'], ['resueltos', 'Resueltos'], ['todos', 'Todos']], fil.ver)}</select></div><div id="res">${lista(casosFiltrados(), 'No hay casos con este filtro.')}</div>`,
  rep() {
    const a = rep.actual, b = rep.anterior;
    return `<div class="hd"><div><h1>${a.respuesta_min == null ? 'Sin respuestas medidas' : `La respuesta típica es de ${a.respuesta_min} minutos`}</h1><p class="mu">Del ${f(a.desde)} al ${f(a.hasta)}. La meta interna es de ${a.meta} minutos en horario de atención.</p></div><div class="row"><button class="b ${per === 'sem' ? 'on' : ''}" type="button" data-per="sem">7 días</button><button class="b ${per === 'mes' ? 'on' : ''}" type="button" data-per="mes">28 días</button><button class="b red" type="button" data-a="copiar">Copiar resumen</button></div></div>
<div class="kp"><div><strong>${a.recibidos}</strong><span class="mu">casos recibidos, antes ${b.recibidos}</span></div><div><strong>${pct(a.recibidos_resueltos, a.recibidos)}</strong><span class="mu">de ellos ya resueltos, antes ${pct(b.recibidos_resueltos, b.recibidos)}</span></div><div><strong>${pct(a.en_meta, a.con_respuesta)}</strong><span class="mu">dentro de la meta, antes ${pct(b.en_meta, b.con_respuesta)}</span></div><div><strong>${a.estrellas == null ? 'Sin dato' : String(a.estrellas).replace('.', ',')}</strong><span class="mu">estrellas en promedio, ${a.resenas} ${a.resenas === 1 ? 'reseña' : 'reseñas'}</span></div></div>
<div class="g2"><div class="pn"><h2>Casos por tema</h2>${barras(a.por_tema, 'Sin casos en este periodo.')}</div><div class="pn"><h2>Casos por canal</h2>${barras(a.por_canal, 'Sin casos en este periodo.')}</div></div>
<div class="pn"><h2>Casos por tienda</h2>${barras(a.por_tienda, 'Sin casos en este periodo.')}</div>
<div class="pn"><h2>Pedidos retrasados hoy, por tienda</h2>${barras(a.retrasados_por_tienda, 'No hay pedidos retrasados.')}</div>`;
  },
  adm() {
    const L = [['cliente', 'Responder a un cliente'], ['tienda', 'Responder a una tienda'], ['sin_tienda', 'Pedido sin tienda'], ['sin_guia', 'Pedido sin guía'], ['sin_recoger', 'Guía sin recoger'], ['ruta_bogota', 'En ruta, Bogotá'], ['ruta_resto', 'En ruta, resto del país'], ['meta_minutos', 'Meta de respuesta, en minutos']];
    return `<div class="hd"><div><h1>Administración</h1><p class="mu">Usuarios y plazos. Solo la ve el administrador.</p></div><button class="b on" type="button" data-a="usuario">Crear usuario</button></div>
<div class="pn"><h2>Usuarios</h2><table class="stack"><thead><tr><th>Persona</th><th>Rol</th><th>Acceso</th><th>Contraseña</th></tr></thead><tbody>${D.usuarios.map((u) => { const y = u.user_id === D.yo.user_id ? ' disabled' : ''; return `<tr><td data-l="Persona"><b>${esc(u.nombre)}</b><br><span class="mu">${esc(u.correo)}</span></td><td data-l="Rol"><select class="in" data-rol="${esc(u.user_id)}" aria-label="Rol de ${esc(u.nombre)}"${y}>${op(Object.entries(ROL), u.rol)}</select></td><td data-l="Acceso"><button class="b ${u.activo ? 'on' : ''}" type="button" data-act="${esc(u.user_id)}" data-v="${u.activo ? 0 : 1}"${y}>${u.activo ? 'Desactivar' : 'Activar'}</button></td><td data-l="Contraseña"><button class="b" type="button" data-res="${esc(u.user_id)}"${y}>Restablecer</button></td></tr>`; }).join('')}</tbody></table></div>
<form class="pn" id="pl"><h2>Plazos en días hábiles</h2><div class="g2">${L.map(([k, t]) => `<label for="pl-${k}">${t}<input class="in" type="number" id="pl-${k}" name="${k}" min="1" max="${k === 'meta_minutos' ? 480 : 60}" required value="${D.plazos[k]}"></label>`).join('')}</div><button class="b on izq">Guardar plazos</button></form>`;
  },
};
const acceso = (t, p, form) => `<div class="l"><h1>Odín</h1><p>La aplicación del equipo de UB Cuarenta.</p></div><div><form class="acc" id="${form}"><h2>${t}</h2>${p}<p class="err" id="er" role="alert" hidden></p></form></div>`;
function pinta() {
  const dentro = D && !D.yo.debe_cambiar; $('#ing').hidden = dentro; $('#app').hidden = !dentro;
  if (!dentro) {
    $('#ing').innerHTML = D ? acceso('Crea tu contraseña', '<p class="mu">Es tu primer ingreso o alguien restableció tu clave. Usa al menos 10 caracteres.</p><label for="k-a">Contraseña temporal<input class="in" id="k-a" name="actual" type="password" autocomplete="current-password" required></label><label for="k-n">Contraseña nueva<input class="in" id="k-n" name="nueva" type="password" autocomplete="new-password" minlength="10" maxlength="72" required></label><button class="b red">Guardar y entrar</button>', 'fk1')
      : acceso('Entrar', '<label for="i-c">Correo<input class="in" id="i-c" name="correo" type="email" autocomplete="username" required></label><label for="i-k">Contraseña<input class="in" id="i-k" name="clave" type="password" autocomplete="current-password" required></label><button class="b red">Entrar</button><p class="mu">Si olvidaste tu contraseña, pídele al administrador que la restablezca.</p>', 'fe');
    return;
  }
  const ve = NAV.filter(([k]) => (D.yo.rol === 'consulta' ? k === 'rep' : k !== 'adm' || D.yo.rol === 'admin'));
  $('#nav').innerHTML = '<b>Odín</b>' + ve.map(([k, t]) => `<button type="button" data-ir="${k}"${k === vista ? ' aria-current="page"' : ''}><span>${t}</span>${k === 'dia' ? `<span>${hoy().length}</span>` : ''}</button>`).join('') + '<button class="fin" type="button" data-a="salir">Salir</button>';
  $('#m').innerHTML = V[vista](); document.querySelectorAll('[data-w]').forEach((e) => (e.style.width = e.dataset.w + '%'));
}
const muestra = (h) => { const d = $('#dg'); d.innerHTML = h; if (!d.open) d.showModal(); };
async function abre(id) {
  const x = D.casos.find((y) => y.id === id); if (!x) return; abierto = x; const r = x.estado === 'resuelto', asignable = x.tipo === 'pedido' && !r && ['Sin tienda', 'Sin guía'].includes(x.etapa);
  muestra(`<div><div class="row top"><span class="mu">${[x.referencia, x.canal, x.tienda].filter(Boolean).map(esc).join(' · ')}</span><button class="b" type="button" data-a="cerrar">Cerrar</button></div><h2>${esc(x.quien)}</h2><p>${esc(x.detalle)}</p>${x.accion ? `<div class="do"><b>Qué hacer</b><p>${esc(x.accion)}</p></div>` : ''}
<p class="mu">Plazo interno: ${f(x.vence)}${x.legal ? ` · Límite legal: ${f(x.legal)}` : ''}</p>
${asignable ? `<label for="d-ti">Tienda que despacha<select class="in" id="d-ti">${op(D.tiendas, elige[x.id] || x.tienda || x.sugerida)}</select></label>${x.motivo_sugerencia && x.etapa === 'Sin tienda' ? `<p class="mu">Sugerencia: ${esc(x.sugerida)}. ${esc(x.motivo_sugerencia)}</p>` : ''}<button class="b red" type="button" data-a="tienda">${x.etapa === 'Sin tienda' ? 'Asignar tienda' : 'Cambiar tienda'}</button>` : ''}
${x.tipo !== 'pedido' ? `<label for="d-tc">Tienda del caso, necesaria para cerrarlo<select class="in" id="d-tc">${op([...(x.tienda ? [] : [['', 'Por definir']]), ...new Set([...(x.tienda ? [x.tienda] : []), ...D.tiendas, ...D.sin_fisica])], x.tienda || '')}</select></label><label for="d-re">Respuesta, revísala antes de enviarla<textarea class="in" id="d-re" rows="6" maxlength="4000">${esc(x.respuesta)}</textarea></label><div class="row"><button class="b" type="button" data-a="copiar-r">Copiar respuesta</button>${x.primera_respuesta_en ? `<span class="mu">Respondido el ${hora(x.primera_respuesta_en)}</span>` : '<button class="b" type="button" data-g="respondido">Ya le respondí</button>'}</div>` : ''}
<label for="d-no">Nota interna<textarea class="in" id="d-no" rows="2" maxlength="1000" placeholder="Por ejemplo: hablé con la tienda, responde mañana"></textarea></label><p class="err" id="er" role="alert" hidden></p>
<div class="row">${r ? '<button class="b on" type="button" data-g="pendiente">Reabrir</button>' : `<button class="b on" type="button" data-g="resuelto">Marcar resuelto</button>${x.estado === 'gestion' ? '' : '<button class="b" type="button" data-g="gestion">En gestión</button>'}`}<button class="b" type="button" data-g="nota">Guardar</button></div>
<div><h3 class="sub">Historial</h3><ul class="hist" id="hi"><li class="mu">Cargando…</li></ul></div></div>`);
  try { const h = await api('historial&id=' + id); if (abierto === x && $('#hi')) $('#hi').innerHTML = h.movimientos.map((m) => `<li>${esc(m.texto)}<br><span class="mu">${esc(m.quien)}, ${hora(m.creado_en)}</span></li>`).join('') || '<li class="mu">Todavía no hay movimientos.</li>'; } catch (e) { if ($('#hi')) $('#hi').textContent = e.message; }
}
const formCaso = () => muestra(`<form id="fc"><div class="row top"><h2>Registrar caso</h2><button class="b" type="button" data-a="cerrar">Cancelar</button></div><label for="n-q">Cliente o tienda<input class="in" id="n-q" name="quien" required maxlength="80"></label><div class="g2"><label for="n-t">Tema<select class="in" id="n-t" name="tema">${op(D.temas)}</select></label><label for="n-c">Canal<select class="in" id="n-c" name="canal">${op(D.canales)}</select></label><label for="n-ti">Tienda<select class="in" id="n-ti" name="tienda">${op([['', 'Por definir'], ...D.tiendas, ...D.sin_fisica])}</select></label><label class="chk"><input type="checkbox" id="n-u" name="urgente">Es urgente</label></div><label for="n-d">Qué pasa<textarea class="in" id="n-d" name="detalle" rows="4" required maxlength="1000"></textarea></label><p class="mu">No escribas la cédula del cliente. El plazo y el límite legal se calculan solos.</p><p class="err" id="er" role="alert" hidden></p><button class="b red">Guardar caso</button></form>`);
const formUsuario = () => muestra(`<form id="fu"><div class="row top"><h2>Crear usuario</h2><button class="b" type="button" data-a="cerrar">Cancelar</button></div><label for="u-n">Nombre<input class="in" id="u-n" name="nombre" required maxlength="60"></label><label for="u-c">Correo<input class="in" id="u-c" name="correo" type="email" required maxlength="120"></label><label for="u-r">Rol<select class="in" id="u-r" name="rol">${op(Object.entries(ROL), 'servicio')}</select></label><p class="err" id="er" role="alert" hidden></p><button class="b red">Crear usuario</button></form>`);
const verClave = (c) => muestra(`<div><h2>Contraseña temporal</h2><p class="do clave">${esc(c)}</p><p>Entrégala en persona o por llamada. Solo se muestra esta vez, y la aplicación pedirá cambiarla al entrar.</p><button class="b on izq" type="button" data-a="cerrar">Listo</button></div>`);
const copia = (t, m) => navigator.clipboard.writeText(t).then(() => aviso(m), () => aviso('No se pudo copiar. Selecciona el texto y cópialo'));
const resumen = () => { const a = rep.actual, b = rep.anterior; return `Servicio al Cliente, del ${f(a.desde)} al ${f(a.hasta)}\nCasos recibidos: ${a.recibidos} (antes ${b.recibidos})\nYa resueltos: ${a.recibidos_resueltos} (${pct(a.recibidos_resueltos, a.recibidos)})\nRespuesta típica: ${a.respuesta_min == null ? 'sin dato' : a.respuesta_min + ' minutos'}, ${pct(a.en_meta, a.con_respuesta)} dentro de la meta de ${a.meta}\nCalificación promedio: ${a.estrellas == null ? 'sin dato' : String(a.estrellas).replace('.', ',') + ' de 5'}\nPedidos retrasados hoy: ${a.retrasados_por_tienda.reduce((s, x) => s + x.n, 0)}`; };

// Ejecuta una acción sin permitir dobles clics, y muestra el error junto al formulario o en el aviso.
let ocupado = false;
async function hacer(fn) {
  if (ocupado) return; ocupado = true; document.body.setAttribute('aria-busy', 'true');
  try { await fn(); } catch (e) { const er = $('#dg').open ? $('#dg #er') : $('#er'); if (er) { er.textContent = e.message; er.hidden = false; } else aviso(e.message); if (e.status === 409) cargar().catch(() => {}); } finally { ocupado = false; document.body.removeAttribute('aria-busy'); }
}
const cerrar = () => { $('#dg').close(); abierto = null; };
const A = {
  nuevo: formCaso, usuario: formUsuario, cerrar, revisar() { vista = 'ped'; etapa = 'Sin tienda'; pinta(); },
  salir: () => hacer(async () => { await api('salir', {}); D = null; rep = null; vista = 'dia'; pinta(); }), copiar: () => copia(resumen(), 'Resumen copiado'), 'copiar-r': () => copia($('#d-re').value, 'Respuesta copiada. Todavía no se ha enviado'),
  asignar: () => hacer(async () => { const r = await api('asignar', { pedidos: sugeridos().map((x) => ({ id: x.id, version: x.version, tienda: elige[x.id] || x.sugerida })) }); await cargar(); aviso(`${r.hechos === 1 ? '1 pedido asignado' : r.hechos + ' pedidos asignados'}${r.fallas.length ? `. ${r.fallas.length} sin asignar: ${r.fallas[0]}` : ''}`); }),
  tienda: () => hacer(async () => { await api('asignar', { pedidos: [{ id: abierto.id, version: abierto.version, tienda: $('#d-ti').value }] }); cerrar(); await cargar(); aviso('Tienda asignada'); }),
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset;
  if (d.a) A[d.a](); else if (d.id) abre(+d.id); else if (d.et) { etapa = d.et; pinta(); }
  else if (d.ir) hacer(async () => { if (d.ir === 'rep') await cargarReporte(); vista = d.ir; pinta(); scrollTo(0, 0); });
  else if (d.per) hacer(async () => { per = d.per; await cargarReporte(); pinta(); });
  else if (d.g) hacer(async () => { const c = { id: abierto.id, version: abierto.version, nota: $('#d-no').value }; if ($('#d-re')) { c.respuesta = $('#d-re').value; c.tienda = $('#d-tc').value; } if (d.g === 'respondido') c.respondido = true; else if (d.g !== 'nota') c.estado = d.g; await api('gestionar', c); cerrar(); await cargar(); aviso({ resuelto: 'Marcado como resuelto', gestion: 'Quedó en gestión', pendiente: 'Caso reabierto', respondido: 'Respuesta registrada', nota: 'Guardado' }[d.g]); });
  else if (d.act) hacer(async () => { await api('usuario', { user_id: d.act, activo: d.v === '1' }); await cargar(); aviso(d.v === '1' ? 'Acceso activado' : 'Acceso desactivado'); });
  else if (d.res) hacer(async () => { const r = await api('usuario', { user_id: d.res, restablecer: true }); await cargar(); verClave(r.clave); });
});
document.addEventListener('change', (e) => {
  const t = e.target; if (t.id === 'fk') { fil.tipo = t.value; pinta(); } else if (t.id === 'fv') { fil.ver = t.value; pinta(); } else if (t.dataset.el) elige[t.dataset.el] = t.value;
  else if (t.dataset.rol) hacer(async () => { try { await api('usuario', { user_id: t.dataset.rol, rol: t.value }); aviso('Rol actualizado'); } finally { if (D) await cargar(); } });
});
document.addEventListener('input', (e) => { if (e.target.id === 'q') { fil.q = e.target.value; $('#res').innerHTML = lista(casosFiltrados(), 'No hay casos con este filtro.'); } });
document.addEventListener('submit', (e) => {
  e.preventDefault(); const o = Object.fromEntries(new FormData(e.target)), id = e.target.id;
  hacer(async () => {
    if (id === 'fe') { await api('entrar', o); vista = 'dia'; await cargar(); } else if (id === 'fk1') { await api('clave', o); await cargar(); }
    else if (id === 'fc') { await api('caso', { ...o, urgente: !!o.urgente }); cerrar(); vista = 'cas'; Object.assign(fil, { tipo: '', q: '', ver: 'abiertos' }); await cargar(); aviso('Caso registrado'); }
    else if (id === 'fu') { const r = await api('usuario', o); await cargar(); verClave(r.clave); } else if (id === 'pl') { await api('plazos', o); await cargar(); aviso('Plazos guardados. Aplican a lo nuevo'); }
  });
});
$('#dg').addEventListener('close', () => (abierto = null));
// Se actualiza sola cada minuto, solo si no hay nada a medio escribir.
setInterval(() => { const a = document.activeElement; if (D && !D.yo.debe_cambiar && !document.hidden && !ocupado && !$('#dg').open && vista !== 'adm' && !(a && a.matches('input,select,textarea'))) cargar().catch(() => {}); }, 60000);
cargar().catch((e) => { D = null; pinta(); if (e.status !== 401) aviso(e.message); });
