// Clasificá Paysandú — versión web liviana.
// Una sola pantalla con tres partes fijas (encabezado, cuerpo, base de tachos).
// El camino (ficha, residuo, respuestas, paneles) vive en el hash de la URL,
// así que el botón "atrás" del celular vuelve un paso y los enlaces se comparten.

import { Paquete, Buscador, siguiente, opcionPorId, MINIMO_LETRAS } from './dominio.js';
import { tachoSVG, tachoMini, octogonoSVG, icono, tilde, cruz, JARRA, BORDE_TIERRA } from './dibujos.js';
import { svgObjeto } from './objetos.js';

const NOMBRE_APP = 'Clasificá Paysandú';
const SIN_FUENTE = 'Intendencia de Paysandú · UGACC (en revisión)';
const AVISO_REVISION = 'Esta respuesta está en revisión.';
const FRASE_SIN_NOMBRE = 'Vamos con preguntas.';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const sinAnimar = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

// ------------------------------------------------------------------ estado

const estado = {
  paquete: null,
  buscador: null,
  carga: 'cargando', // cargando | listo | error
  consulta: '',
  claveVista: null,
  claveCabecera: null,
  primeraVez: true,
  rastroPrevio: { id: null, n: 0 },
  hashInicial: location.hash,
  instalar: null,
};

const el = {
  app: $('#app'), cabecera: $('#cabecera'), vista: $('#vista'), marco: $('#marco'),
  base: $('#base'), capas: $('#capas'), anuncio: $('#anuncio'),
};

// ---------------------------------------------------------------- rutas

/** #/ , #/tipo/x , #/r/residuo/resp1,resp2?sn,fuente , #/reglas , #/licencias */
function parsear(hash = location.hash) {
  const [ruta, banderas = ''] = hash.replace(/^#/, '').split('?');
  const partes = ruta.split('/').filter(Boolean).map((p) => { try { return decodeURIComponent(p); } catch { return p; } });
  const flags = new Set(banderas.split(',').filter(Boolean));
  const [vista = 'inicio', id = null, resp = ''] = partes;
  return { vista, id, resp: resp ? resp.split(',') : [], flags };
}

function armar({ vista, id, resp = [], flags = [] }) {
  let h = '#/';
  if (vista !== 'inicio') {
    h += vista;
    if (id) h += '/' + encodeURIComponent(id);
    if (resp.length) h += '/' + resp.map(encodeURIComponent).join(',');
  }
  const f = [...flags];
  return f.length ? `${h}?${f.join(',')}` : h;
}

const indice = () => history.state?.i ?? 0;

function navegar(hash) {
  if (hash === location.hash) { render(); return; }
  history.pushState({ i: indice() + 1 }, '', hash);
  render();
}

function reemplazar(hash) {
  history.replaceState({ i: indice() }, '', hash);
  render();
}

function atras() {
  if (indice() > 0) history.back();
  else reemplazar('#/');
}

/** Vuelve al inicio deshaciendo los pasos del recorrido (así "atrás" no repite pantallas). */
function irInicio() {
  estado.consulta = '';
  const i = indice();
  const inicial = parsear(estado.hashInicial);
  if (i > 0 && inicial.vista === 'inicio') history.go(-i);
  else navegar('#/');
}

function conBandera(b) {
  const r = parsear();
  navegar(armar({ ...r, flags: new Set([...r.flags, b]) }));
}

function quitarBandera(b) {
  const r = parsear();
  if (!r.flags.has(b)) return;
  if (indice() > 0) { history.back(); return; }
  r.flags.delete(b);
  reemplazar(armar(r));
}

// ----------------------------------------------------------- piezas de UI

function btnR({ texto, etiqueta, ico, id = '', accion, clase = '', extra = '' }) {
  const a11y = etiqueta && etiqueta !== texto ? ` aria-label="${esc(etiqueta)}"` : '';
  return `<button type="button" class="btn-r ${clase}" ${id ? `id="${id}"` : ''} data-accion="${accion}" ${extra}${a11y}>`
    + `${texto ? `<span>${esc(texto)}</span>` : ''}<span class="circ">${icono(ico, 1)}</span></button>`;
}

function saludo() {
  const h = new Date().getHours();
  const momento = h >= 6 && h < 12 ? 'Buen día.' : h >= 12 && h < 20 ? 'Buenas tardes.' : 'Buenas noches.';
  return `${momento} ¿Vamo' a clasificar?`;
}

function anunciar(texto) {
  el.anuncio.textContent = '';
  setTimeout(() => { el.anuncio.textContent = texto; }, 60);
}

function titulo(parte) {
  document.title = parte ? `${parte} · ${NOMBRE_APP}` : NOMBRE_APP;
}

// ------------------------------------------------------------ cabecera

function pintarCabecera(modo) {
  const clave = modo;
  if (estado.claveCabecera === clave) return;
  estado.claveCabecera = clave;
  const menu = btnR({ texto: 'Menú', ico: 'menu', id: 'btn-menu', accion: 'menu',
    extra: 'aria-expanded="false" aria-controls="capa-menu"' });
  if (modo === 'ficha' || modo === 'pagina') {
    el.cabecera.innerHTML = btnR({ texto: 'Atrás', etiqueta: 'Atrás: volver', ico: 'izquierda', accion: 'atras', clase: 'al-inicio' })
      + (modo === 'ficha' ? menu : '');
  } else {
    el.cabecera.innerHTML = `<p id="nombre-app">${NOMBRE_APP}</p>${menu}`;
  }
}

// ---------------------------------------------------------------- base

function pintarBase() {
  el.base.innerHTML = `
    <div class="pleg" id="pleg-escena"><div>
      <div class="escena" aria-hidden="true">
        <div class="col">${tachoSVG('negro')}</div>
        <div class="medio" id="medio"></div>
        <div class="col">${tachoSVG('verde')}</div>
      </div></div></div>
    <div class="piso" aria-hidden="true"><i></i><i></i></div>
    <div class="rotulo-piso"><span><b>Negro</b> · mezclados</span><span><b>Verde</b> · valorizables</span></div>
    <div class="pleg cerrado" id="pleg-bajo"><div><p class="rotulo-tachos bajo-tachos" aria-hidden="true">Tus dos tachos</p></div></div>`;
}

function actualizarBase(modo, objeto = null, no = false) {
  el.app.dataset.modo = modo;
  $('#pleg-escena').classList.toggle('cerrado', modo === 'ficha' || modo === 'pagina');
  $('#pleg-bajo').classList.toggle('cerrado', modo !== 'conversacion');
  el.base.hidden = modo === 'pagina';
  el.base.classList.toggle('tachos-no', no);
  $('#medio').innerHTML = modo === 'inicio'
    ? '<p class="rotulo-tachos">Tus dos tachos</p>'
    : objeto ? svgObjeto(objeto, 3.5, 'objeto-medio') : '';
}

// -------------------------------------------------------------- render

let evitarFoco = true; // en la primera carga no se mueve el foco: la persona no tocó nada todavía

function conRolLista() {
  // VoiceOver de Safari no lee como lista las ul/ol con list-style:none sin este rol
  $$('ul, ol').forEach((l) => l.setAttribute('role', 'list'));
}

function render() {
  const r = parsear();
  const listo = estado.carga === 'listo';
  let vista = r.vista;
  if (!['inicio', 'tipo', 'r', 'reglas', 'licencias'].includes(vista)) vista = 'inicio';
  const p = estado.paquete;
  // enlaces que ya no existen (el contenido pudo cambiar): se vuelve al inicio sin romper nada
  if (listo && ((vista === 'tipo' && !p.hayTipo(r.id)) || (vista === 'r' && !p.hayResiduo(r.id)))) {
    vista = 'inicio';
    history.replaceState({ i: indice() }, '', '#/');
  }
  // la ficha o el residuo esperan al contenido; mientras tanto se ve el inicio
  if (!listo && (vista === 'tipo' || vista === 'r')) vista = 'inicio';

  let paso = null;
  if (listo && vista === 'r') {
    try { paso = siguiente(p, r.id, r.resp); } catch { vista = 'inicio'; history.replaceState({ i: indice() }, '', '#/'); }
  }

  const modo = vista === 'tipo' ? 'ficha' : vista === 'r' ? 'conversacion' : (vista === 'reglas' || vista === 'licencias') ? 'pagina' : 'inicio';
  const clave = vista === 'r' ? `r/${r.id}/${r.resp.join(',')}/${r.flags.has('sn')}` : `${vista}/${r.id ?? ''}/${listo}`;
  const cambioVista = clave !== estado.claveVista;
  const hayResultado = paso?.tipo === 'resultado';

  pintarCabecera(modo);
  const lleno = hayResultado && (paso.tipoResultado === 'verde' || paso.tipoResultado === 'negro');
  actualizarBase(modo, hayResultado && paso.tipoResultado === 'ninguno' ? paso.residuo.pictograma : null,
    hayResultado && paso.tipoResultado === 'ninguno');

  if (cambioVista) {
    estado.claveVista = clave;
    let foco = null;
    if (vista === 'tipo' && listo) foco = vistaFicha(p.tipo(r.id));
    else if (vista === 'r' && listo) foco = vistaConversacion(r, paso);
    else if (vista === 'reglas') foco = vistaReglas();
    else if (vista === 'licencias') foco = vistaLicencias();
    else foco = vistaInicio();
    el.vista.scrollTop = 0;
    if (!evitarFoco && foco) foco.focus({ preventScroll: true });
    if (vista === 'r' && listo && paso.tipo === 'pregunta') verPregunta();
  }
  pintarResultado(hayResultado ? paso : null, lleno, cambioVista);
  pintarCapas(r, paso);
  conRolLista();
  pistaResultado();
  pistaVista();
  estado.primeraVez = false;
}

// -------------------------------------------------------------- inicio

function vistaInicio() {
  titulo('');
  el.vista.innerHTML = `
    <div class="vista" id="inicio">
      <p class="saludo">${esc(saludo())}</p>
      <h1 class="cartel h-inicio" tabindex="-1">¿Qué tenés en la mano?</h1>
      <form class="buscador" role="search" id="form-buscar" action="#">
        <div class="campo">
          <span class="buscar-lupa">${icono('lupa', 1.375)}</span>
          <input id="q" type="search" name="q" inputmode="search" enterkeyhint="search" autocomplete="off"
            autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="botella, caja, pilas…"
            aria-label="Escribí qué tenés en la mano" value="${esc(estado.consulta)}">
          <span id="borrar-lugar"></span>
        </div>
      </form>
      <div id="zona"></div>
    </div>`;
  pintarZona();
  return (buscando() && $('#zona h2[tabindex]')) || $('.h-inicio');
}

const buscando = () => estado.consulta.trim().length >= MINIMO_LETRAS;
const coincidencias = () => estado.buscador?.buscar(estado.consulta) ?? [];

function pintarZona() {
  const zona = $('#zona');
  if (!zona) return;
  const p = estado.paquete;
  const buscandoAhora = buscando();
  $('.saludo')?.toggleAttribute('hidden', buscandoAhora);
  $('.h-inicio')?.classList.toggle('solo-lectores', buscandoAhora);
  $('#borrar-lugar').innerHTML = estado.consulta
    ? btnR({ texto: '', etiqueta: 'Borrar y empezar de nuevo', ico: 'cerrar', accion: 'borrar' }) : '';

  if (estado.carga === 'cargando') { zona.innerHTML = '<p class="cargando etiqueta-seccion" role="status">Cargando las reglas…</p>'; return; }
  if (estado.carga === 'error') {
    zona.innerHTML = `<div class="error-carga" role="alert"><h2 class="cartel">No pude cargar las reglas.</h2>
      <p>Revisá tu conexión y probá de nuevo.</p>${btnR({ texto: 'Reintentar', ico: 'repetir', accion: 'reintentar' })}</div>`;
    return;
  }
  if (!buscandoAhora) {
    zona.innerHTML = `
      <h2 class="etiqueta-seccion">Explorá por tipo</h2>
      <div class="tipos-caja"><div class="tipos${p.tipos.length % 2 ? ' tipos--impar' : ''}">${p.tipos.map((t, i) => {
        const tacho = t.tacho === 'verde' ? 'Va al tacho verde' : t.tacho === 'negro' ? 'Va al tacho negro' : 'Guardalo aparte';
        const unir = (s) => (s.split(' ').length > 2 ? s.replace(/ (\S+)$/, '\u00a0$1') : s); // las dos últimas palabras no se separan
        const marca = t.tacho ? tachoMini() : octogonoSVG();
        return `
        <a class="tipo t-${esc(t.id)}" href="${armar({ vista: 'tipo', id: t.id })}" style="--i:${i}" data-tacho="${esc(t.tacho ?? '')}"
          aria-label="${esc(`${t.titulo}: ${t.bajada.toLowerCase()}. ${tacho}. Ver ficha`)}">
          ${icono(t.id, 1.875)}<span class="tipo-t">${esc(t.titulo)}</span><span class="tipo-b">${esc(unir(t.bajada))}</span>
          <span class="tipo-v">${marca}<span>${esc(unir(tacho))}</span></span>
          <span class="chev">${icono('chevron', 1.375)}</span></a>`;
      }).join('')}</div></div>
      <div class="aparte"><button type="button" class="btn-r" data-accion="sin-nombre"><span>No sé de qué tipo es</span><span class="circ">${icono('derecha', 1)}</span></button></div>`;
    return;
  }
  const lista = coincidencias();
  if (!lista.length) {
    const frase = p.textos.sin_coincidencias;
    const corte = frase.indexOf('. ');
    const tit = corte < 0 ? frase : frase.slice(0, corte + 1);
    const resto = corte < 0 ? '' : frase.slice(corte + 2);
    zona.innerHTML = `<div class="sin-resultados"><h2 class="cartel" tabindex="-1">${esc(tit)}</h2>${resto ? `<p>${esc(resto)}</p>` : ''}</div>
      <button type="button" class="leng" data-accion="preguntame"><span class="leng-cuerpo">${svgObjeto('neutro', 2.5)}<span class="leng-texto">Preguntame</span></span></button>`;
    avisarBusqueda(`${tit} ${resto}`);
    return;
  }
  const tit = lista.length === 1 ? 'Encontré esto' : `Encontré ${lista.length}: elegí el tuyo`;
  zona.innerHTML = `<div class="zona-buscar"><h2 class="etiqueta-seccion" tabindex="-1">${tit}</h2>
    ${lista.map((c) => `<a class="leng" href="${armar({ vista: 'r', id: c.residuo.id })}"><span class="leng-cuerpo">${svgObjeto(c.residuo.pictograma, 2.5)}<span class="leng-texto">${esc(c.residuo.nombre)}</span></span></a>`).join('')}</div>`;
  avisarBusqueda(tit);
}

let temporizadorAviso = 0;
function avisarBusqueda(texto) {
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => anunciar(texto), 700);
}

function enviarBusqueda() {
  const p = estado.paquete;
  if (!p || !buscando()) return;
  const c = coincidencias();
  if (c.length > 1) {
    anunciar('Elegí uno de la lista');
    $('.zona-buscar a.leng')?.focus();
  } else if (c.length === 1) navegar(armar({ vista: 'r', id: c[0].residuo.id }));
  else if (c.length === 0) navegar(armar({ vista: 'r', id: p.residuoGeneral.id }));
}

function sinNombre() {
  const p = estado.paquete;
  if (p) navegar(armar({ vista: 'r', id: p.residuoGeneral.id, flags: ['sn'] }));
}

// ---------------------------------------------------------- conversación

function rastroDe(p, r) {
  const salida = [];
  let destino = p.residuo(r.id).inicio;
  for (const id of r.resp) {
    const q = p.pregunta(destino.pregunta);
    const o = opcionPorId(q, id);
    salida.push({ pregunta: q, opcion: o });
    destino = o.destino;
  }
  return salida;
}

function vistaConversacion(r, paso) {
  const p = estado.paquete;
  const residuo = p.residuo(r.id);
  const sn = r.flags.has('sn');
  const rastro = rastroDe(p, r);
  const nombre = residuo.en_catalogo ? residuo.nombre : (sn ? 'no sé qué es' : 'no está en la lista');
  const frase = residuo.en_catalogo || !sn ? residuo.frase_asistente : FRASE_SIN_NOMBRE;
  const previo = estado.rastroPrevio.id === r.id ? estado.rastroPrevio.n : -1;
  estado.rastroPrevio = { id: r.id, n: rastro.length };
  titulo(residuo.en_catalogo ? residuo.nombre : 'Preguntas');

  const filas = [
    `<li class="${previo < 0 ? 'nuevo' : ''}"><button type="button" class="renglon" data-accion="inicio"
      aria-label="${esc(`Tu residuo: ${nombre}. Elegí para cambiarlo.`)}">${svgObjeto(residuo.pictograma, 2.25)}
      <span class="r-tu">Tu residuo:</span><span class="r-nombre">${esc(nombre)}</span>
      <span class="editar">${icono('repetir', .875)}</span></button></li>`,
    ...rastro.map((x, i) => `<li class="${i >= previo && previo >= 0 ? 'nuevo' : ''}"><button type="button" class="renglon" data-accion="volver" data-i="${i}"
      aria-label="${esc(`${x.pregunta.rotulo}, tu respuesta: ${x.opcion.texto}. Elegí para cambiarla.`)}">
      <span class="r-pre">${esc(x.pregunta.rotulo)}</span><span class="r-res">${esc(x.opcion.texto)}</span>
      <span class="editar">${icono('repetir', .875)}</span></button></li>`),
  ];

  let pregunta = '';
  let foco = null;
  if (paso.tipo === 'pregunta') {
    pregunta = htmlPregunta(paso.pregunta)
      + (rastro.length ? `<div class="reiniciar">${btnR({ texto: 'Empezar de nuevo', ico: 'repetir', accion: 'reiniciar' })}</div>` : '');
  }
  el.vista.innerHTML = `<div class="vista" id="conv" data-residuo="${esc(r.id)}">
    <ul class="rastro" aria-label="Tu residuo hasta ahora">${filas.join('')}</ul>
    <p class="frase">${esc(frase)}</p>${pregunta}</div>`;
  foco = $('#conv .pregunta h1');
  return foco ?? el.vista;
}

function htmlPregunta(q) {
  const resto = q.opciones.filter((o) => !o.no_se);
  const noSe = q.opciones.filter((o) => o.no_se);
  const dos = resto.length === 2;
  const opcion = (o) => {
    const conImagen = q.con_imagenes && o.pictograma && !o.no_se;
    const etiqueta = o.subtexto ? `${o.texto}: ${o.subtexto}` : o.texto;
    return `<button type="button" class="leng ${o.no_se ? 'nosabe' : ''}" data-op="${esc(o.id)}" aria-label="${esc(etiqueta)}">
      <span class="leng-cuerpo">${conImagen ? svgObjeto(o.pictograma, dos ? 2.875 : 2.5) : ''}
      <span class="leng-texto">${esc(o.texto)}${o.subtexto ? `<small>${esc(o.subtexto)}</small>` : ''}</span></span></button>`;
  };
  return `<div class="pregunta">
    <h1 class="cartel" tabindex="-1">${esc(q.texto)}</h1>
    ${q.ayuda ? `<p class="ayuda">${esc(q.ayuda)}</p>` : ''}
    <div class="opciones ${dos ? 'dos' : ''} ${dos && q.con_imagenes && resto.some((o) => o.pictograma) ? 'con-img' : ''}">${resto.map(opcion).join('')}</div>
    ${noSe.map((o) => `<div class="opciones nosabe-fila">${opcion(o)}</div>`).join('')}</div>`;
}

/** Deja a la vista la pregunta nueva sin esconder del todo lo ya contestado. */
function verPregunta() {
  requestAnimationFrame(() => {
    const cont = el.vista;
    const preg = $('.pregunta h1', cont);
    if (!preg) return;
    const cr = cont.getBoundingClientRect();
    const rel = (n, abajo) => n.getBoundingClientRect()[abajo ? 'bottom' : 'top'] - cr.top + cont.scrollTop;
    const ultimo = $$('.opciones', cont).pop() ?? preg;
    let t = Math.max(0, Math.min(rel(ultimo, true) + 28 - cr.height, rel(preg, false) - 60));
    const renglones = $$('.rastro > li', cont);
    const salteo = renglones.length <= 3 ? 1 : 0;
    for (const li of renglones.slice(salteo)) {
      const a = rel(li, false), b = rel(li, true);
      if (t > a && t < b) t = b;
    }
    cont.scrollTo({ top: t, behavior: sinAnimar() ? 'auto' : 'smooth' });
  });
}

function elegirOpcion(boton) {
  if (el.vista.dataset.eligiendo) return;
  el.vista.dataset.eligiendo = '1';
  const r = parsear();
  const id = boton.dataset.op;
  boton.classList.add('elegida');
  if (!boton.closest('.dos')) boton.querySelector('.leng-cuerpo').insertAdjacentHTML('beforeend', '<span class="elegido">elegido</span>');
  else boton.querySelector('.leng-texto').insertAdjacentHTML('beforeend', '<small class="elegido" style="color:var(--tinta);font-weight:700">elegido</small>');
  const ir = () => { delete el.vista.dataset.eligiendo; navegar(armar({ vista: 'r', id: r.id, resp: [...r.resp, id], flags: [...r.flags].filter((f) => f === 'sn') })); };
  if (sinAnimar()) ir(); else setTimeout(ir, 160);
}

// ------------------------------------------------------------ resultado

function pintarResultado(paso, lleno, cambioVista) {
  const previo = $('#resultado');
  const clavePrevia = previo?.dataset.clave;
  const clave = paso ? `${paso.residuo.id}|${paso.resultado.id}|${parsear().resp.join(',')}` : null;
  if (!paso) {
    previo?.remove();
    for (const n of [el.cabecera, el.vista, el.base]) n.inert = false;
    return;
  }
  if (clavePrevia === clave) return;
  previo?.remove();
  const p = estado.paquete;
  const t = paso.tipoResultado;
  const sec = t === 'verde' || t === 'negro';
  const nombreResiduo = paso.residuo.en_catalogo ? paso.residuo.nombre.toLowerCase() : p.textos.residuo_sin_nombre;
  const botones = [
    paso.preguntasContestadas > 0
      ? btnR({ texto: t === 'duda' ? 'Preguntame de nuevo' : 'Cambiar respuestas', ico: 'repetir', accion: 'reiniciar' }) : '',
    btnR({ texto: 'Fuente', ico: 'derecha', accion: 'fuente', id: 'btn-fuente' }),
  ].join('');

  let cuerpo;
  if (sec) {
    const palabra = t;
    const frase = paso.titular.endsWith(palabra) ? paso.titular.slice(0, -palabra.length).trimEnd() : paso.titular;
    cuerpo = `<div class="barras" aria-hidden="true">${'<i></i>'.repeat(t === 'verde' ? 3 : 1)}</div>
      <h1 class="sello" tabindex="-1" data-foco><span class="s-frase">${esc(frase)}</span> <span class="s-palabra">${palabra}</span><span class="solo-lectores">, </span>
      <span class="s-bajada">${esc(paso.bajada)}</span></h1>`;
  } else if (t === 'ninguno') {
    cuerpo = `<h1 class="cartel titular-e" tabindex="-1" data-foco>${esc(paso.titular)}.${paso.bajada ? `<span class="solo-lectores"> ${esc(paso.bajada)}.</span>` : ''}</h1>
      <div class="estampa"><div class="oct" aria-hidden="true">${octogonoSVG()}
        <div class="oct-texto"><span class="o1">NO VA EN</span><span class="o2">NINGÚN</span><span class="o2" style="margin-top:0">TACHO</span>${paso.bajada ? `<span class="o3">${esc(paso.bajada)}</span>` : ''}</div></div></div>`;
  } else {
    cuerpo = `<div class="duda-caja"><span class="d1">Va al tacho</span><span class="d2" aria-hidden="true"></span>
      <h1 class="cartel" tabindex="-1" data-foco>${esc(paso.titular)}.</h1></div>`;
  }

  const aviso = paso.resultado.en_revision ? `<p class="aviso-revision">${AVISO_REVISION}</p>` : '';
  const filas = paso.resultado.filas.map((f) => {
    let c;
    if (f.pasos) c = `<ol>${f.pasos.map((x) => `<li><span>${esc(x)}</span></li>`).join('')}</ol>`;
    else c = esc(f.pendiente ?? f.texto ?? '');
    return `<tr><th scope="row">${esc(f.rotulo)}</th><td>${c}</td></tr>`;
  });
  const dl = paso.resultado.donde_llevarlo;
  if (dl) {
    const lineas = [['Dónde', dl.ubicacion], ['Horario', dl.horario], ['Cómo entregarlo', dl.como_entregar], ['Mientras tanto', dl.mientras_tanto]].filter(([, v]) => v != null);
    const pendiente = dl.pendiente === true;
    filas.push(`<tr><th scope="row">${esc(paso.rotuloDondeLlevarlo)}</th><td>${lineas.length
      ? lineas.map(([k, v]) => `<div class="linea-dl"><b>${k}: </b>${esc(v)}</div>`).join('') + (pendiente ? `<div>${esc(p.textos.pendiente_donde_llevarlo)}</div>` : '')
      : esc(p.textos.pendiente_donde_llevarlo)}</td></tr>`);
  }
  const tabla = `<table class="tabla"><caption>Información de descarte</caption>
    <tbody><tr><td class="t-residuo" colspan="2">Residuo: <b>${esc(nombreResiduo)}</b>${paso.resultado.eco ? ` (${esc(paso.resultado.eco)})` : ''}</td></tr>
    ${filas.join('')}
    <tr><td class="t-pie" colspan="2">Regla ${esc(paso.regla.id)} · v${esc(paso.regla.version)} · ${esc(p.fechaLegible)}</td></tr></tbody></table>`;

  const flecha = `<span style="${t === 'verde' ? 'color:var(--verde)' : t === 'negro' ? 'color:var(--tinta)' : 'color:#fff'}">${icono('derecha', 1.25)}</span>`;
  const html = `<section id="resultado" class="res ${t} ${sec ? 'lleno' : t === 'ninguno' ? 'especial' : 'duda'}" data-clave="${esc(clave)}" aria-label="Resultado">
    <div class="res-tope">${btnR({ texto: 'Salir', etiqueta: 'Salir al inicio', ico: 'cerrar', accion: 'inicio' })}</div>
    <div class="res-cuerpo">${cuerpo}${aviso}${tabla}</div>
    <p class="sigue" hidden aria-hidden="true">Sigue más abajo ↓</p>
    <div class="res-pie"><div class="res-botones">${botones}</div><button type="button" class="leng grande ${sec ? 'blanca' : 'tinta'}" data-accion="inicio">
      <span class="leng-cuerpo">${flecha}<span class="leng-texto cartel" style="font-size:1.375rem;letter-spacing:0">Otro residuo</span></span></button></div>
  </section>`;
  (sec ? el.app : el.marco).insertAdjacentHTML('beforeend', html);
  el.cabecera.inert = true; el.vista.inert = true; el.base.inert = sec;
  titulo(paso.titular);
  $('#resultado [data-foco]')?.focus({ preventScroll: true });
}

// ---------------------------------------------------------------- ficha

function vistaFicha(t) {
  const p = estado.paquete;
  titulo(t.titulo);
  const ejemplos = t.ejemplos.map((id) => p.residuo(id));
  const cols = ejemplos.length === 4 ? 2 : 3;
  const filas = [];
  for (let i = 0; i < ejemplos.length; i += cols) {
    filas.push(`<div class="mesada c${cols}">${ejemplos.slice(i, i + cols).map((e) => `<a class="cosa" href="${armar({ vista: 'r', id: e.id })}">${svgObjeto(e.pictograma, 3.75)}<span>${esc(e.atajo ?? e.nombre)}</span></a>`).join('')}</div>`);
  }
  const nota = t.nota ? `<p class="nota">${esc(t.nota)}</p>` : '';
  const dondeTacho = esc(t.en_que_tacho).replace(/(tacho (?:verde|negro))/, '<b>$1</b>');
  const pic = t.tacho == null ? octogonoSVG() : tachoSVG(t.tacho, t.tacho === 'verde' ? 'Tacho verde' : 'Tacho negro');
  el.vista.innerHTML = `<article class="vista ficha t-${esc(t.id)}">
    <header class="ficha-cab">${icono(t.id, 2.5)}<h1 class="cartel" tabindex="-1">${esc(t.titulo)}</h1>
      <p class="f-baj">${esc(t.bajada)}</p><p class="f-que">${esc(t.que_es)}</p></header>
    <section class="en-tacho"><h2>¿En qué tacho va?</h2>
      <div class="en-tacho-fila"><div class="pic">${pic}</div><div><p>${dondeTacho}</p>${nota}</div></div></section>
    <section class="sec sec-ej"><div class="ej-cab"><h2>Ejemplos</h2><span>Tocá uno</span></div>${filas.join('')}</section>
    <section class="sec sec-prep"><h2>Cómo prepararlo</h2><ul>${t.como_prepararlo.map((x) => `<li><span>${esc(x)}</span></li>`).join('')}</ul></section>
    <p class="sec sec-pie">Contenido v${esc(p.info.version)} · ${esc(p.fechaLegible)}</p>
    ${t.compostaje ? bloqueCompostaje(t.compostaje) : ''}</article>`;
  return $('.ficha-cab h1');
}

function bloqueCompostaje(c) {
  const lista = (xs, marca) => `<ul class="listas">${xs.map((x) => `<li>${marca}<span>${esc(x)}</span></li>`).join('')}</ul>`;
  return `<section class="compost">${BORDE_TIERRA}<div class="humus">
    <div class="compost-cab"><div><h2>${esc(c.titulo)}</h2><p class="c-baj">${esc(c.bajada)}</p></div>${JARRA}</div>
    <p class="c-que">${esc(c.que_es)}</p>
    <button type="button" class="c-boton" data-accion="compost" aria-expanded="false" aria-controls="compost-mas"><span>Cómo se hace</span><span class="circ">${icono('abajo', 1)}</span></button>
    <div id="compost-mas" hidden>
      <h3>Qué sí</h3>${lista(c.que_si, tilde('#E0B07F'))}
      <h3>Qué no</h3>${lista(c.que_no, cruz('#F7EEDD'))}<p class="c-porque">${esc(c.por_que_no)}</p>
      <h3>Cómo empezar</h3><ol class="pasos">${c.como_empezar.map((x) => `<li><span>${esc(x)}</span></li>`).join('')}</ol></div>
    ${c.programa_municipal ? `<p class="c-extra">${esc(c.programa_municipal)}</p>` : ''}
    ${c.pendiente ? `<p class="c-pend">Pendiente: ${esc(c.pendiente)}</p>` : ''}</div></section>`;
}

// --------------------------------------------------------------- páginas

function vistaReglas() {
  titulo('Sobre las reglas');
  const info = estado.paquete?.info;
  el.vista.innerHTML = `<article class="vista pagina"><h1 class="cartel" tabindex="-1">Sobre las reglas</h1>
    <p class="caja" style="padding:.75rem;margin-left:var(--g)">${info ? `Reglas v${esc(info.version)} · ${esc(estado.paquete.fechaLegible)}` : 'Reglas sin cargar'}</p>
    <h2>¿Qué son estas reglas?</h2>
    <p>Son reglas preparadas para la Intendencia de Paysandú · UGACC y están en revisión por su equipo. Pueden cambiar.</p>
    <h2>Fuente</h2><p>${SIN_FUENTE}</p>
    <h2>Tus datos</h2>
    <p>Esta página no guarda nada de lo que hacés ni de lo que buscás, no usa cookies, no usa la cámara, no pide tu ubicación ni datos personales. Después de la primera visita funciona sin conexión.</p></article>`;
  return $('.pagina h1');
}

function vistaLicencias() {
  titulo('Licencias');
  el.vista.innerHTML = `<article class="vista pagina"><h1 class="cartel" tabindex="-1">Licencias</h1>
    <h2>Tipografías</h2>
    <p><b>B612</b>, de The B612 Project Authors. Licencia SIL Open Font License 1.1. <a href="fuentes/OFL-B612.txt">Ver texto</a>.</p>
    <p><b>Overpass</b>, de The Overpass Project Authors. Licencia SIL Open Font License 1.1. <a href="fuentes/OFL-Overpass.txt">Ver texto</a>.</p>
    <h2>Dibujos y código</h2><p>Los tachos, los objetos y los íconos son dibujos propios del proyecto.</p></article>`;
  return $('.pagina h1');
}

// ---------------------------------------------------------------- capas

function pintarCapas(r, paso) {
  const abrirMenu = r.flags.has('menu');
  const abrirFuente = r.flags.has('fuente') && paso?.tipo === 'resultado';
  const capa = $('#capa-' + (abrirMenu ? 'menu' : abrirFuente ? 'fuente' : 'x'));
  const hay = { menu: !!$('#capa-menu'), fuente: !!$('#capa-fuente') };

  if (!abrirMenu && hay.menu) { $('#capa-menu').remove(); $('#btn-menu')?.setAttribute('aria-expanded', 'false'); $('#btn-menu')?.focus({ preventScroll: true }); }
  if (!abrirFuente && hay.fuente) {
    $('#capa-fuente').remove();
    for (const n of [$('#resultado')]) if (n) n.inert = false;
    $('#btn-fuente')?.focus({ preventScroll: true });
  }
  if (capa) return;

  if (abrirMenu) {
    const instalar = estado.instalar
      ? `<li><button type="button" data-accion="instalar">${icono('instalar', 1.375)}<span>Instalar en el celular</span></button></li>` : '';
    el.capas.insertAdjacentHTML('beforeend', `<div id="capa-menu"><button type="button" class="menu-velo" data-accion="cerrar-menu" aria-hidden="true" tabindex="-1"></button>
      <nav class="menu" aria-label="Menú"><ul><li><button type="button" data-accion="ir-reglas">${icono('info', 1.375)}<span>Sobre las reglas</span></button></li>
      <li><button type="button" data-accion="ir-licencias">${icono('licencias', 1.375)}<span>Licencias</span></button></li>${instalar}</ul></nav></div>`);
    $('#btn-menu')?.setAttribute('aria-expanded', 'true');
    $('#capa-menu button[data-accion="ir-reglas"]').focus();
  } else if (abrirFuente) {
    const regla = paso.regla;
    const f = regla.fuente;
    const lineas = f && f.documento ? [f.documento, f.emisor, f.ubicacion, f.fecha].filter(Boolean).map(esc) : [];
    if (f?.enlace && /^https?:\/\//i.test(f.enlace)) lineas.push(`<a href="${esc(f.enlace)}" target="_blank" rel="noopener noreferrer">${esc(f.enlace)}</a>`);
    el.capas.insertAdjacentHTML('beforeend', `<div id="capa-fuente"><button type="button" class="velo" data-accion="cerrar-fuente" aria-hidden="true" tabindex="-1"></button>
      <section class="hoja" role="dialog" aria-modal="true" aria-labelledby="hoja-t">
        <div class="hoja-cab"><h2 id="hoja-t">Fuente</h2>${btnR({ texto: 'Cerrar', etiqueta: 'Cerrar la fuente', ico: 'cerrar', accion: 'cerrar-fuente', id: 'btn-cerrar-fuente' })}</div>
        <div class="hoja-cuerpo"><p class="h-regla">Regla ${esc(regla.id)} · versión ${esc(regla.version)}</p>
          ${regla.enunciado ? `<div class="bl"><span class="bl-r">Qué dice la regla</span>${esc(regla.enunciado)}</div>` : ''}
          <div class="bl"><span class="bl-r">Fuente</span>${lineas.length ? lineas.map((l) => `<div>${l}</div>`).join('') : `<b>${SIN_FUENTE}</b>`}</div></div></section></div>`);
    $('#resultado').inert = true;
    $('#btn-cerrar-fuente').focus();
  }
}

// ------------------------------------------------------------- eventos

document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#/"]');
  if (a && !e.defaultPrevented && !(e.metaKey || e.ctrlKey || e.shiftKey || e.button)) {
    e.preventDefault();
    navegar(a.getAttribute('href'));
    return;
  }
  const op = e.target.closest('button[data-op]');
  if (op) { elegirOpcion(op); return; }
  const b = e.target.closest('[data-accion]');
  if (!b) return;
  const r = parsear();
  switch (b.dataset.accion) {
    case 'menu': if (r.flags.has('menu')) quitarBandera('menu'); else conBandera('menu'); break;
    case 'cerrar-menu': quitarBandera('menu'); break;
    case 'ir-reglas': case 'ir-licencias': {
      const destino = b.dataset.accion === 'ir-reglas' ? '#/reglas' : '#/licencias';
      r.flags.delete('menu');
      history.replaceState({ i: indice() }, '', armar(r));
      navegar(destino);
      break;
    }
    case 'instalar': estado.instalar?.prompt(); quitarBandera('menu'); break;
    case 'atras': atras(); break;
    case 'inicio': irInicio(); break;
    case 'volver': navegar(armar({ vista: 'r', id: r.id, resp: r.resp.slice(0, Number(b.dataset.i)), flags: [...r.flags].filter((f) => f === 'sn') })); break;
    case 'reiniciar': navegar(armar({ vista: 'r', id: r.id, flags: [...r.flags].filter((f) => f === 'sn') })); break;
    case 'fuente': conBandera('fuente'); break;
    case 'cerrar-fuente': quitarBandera('fuente'); break;
    case 'sin-nombre': sinNombre(); break;
    case 'preguntame': enviarBusqueda(); break;
    case 'borrar': estado.consulta = ''; $('#q').value = ''; pintarZona(); $('#q').focus(); break;
    case 'reintentar': estado.reintento = true; cargar(); break;
    case 'compost': {
      const abierto = b.getAttribute('aria-expanded') === 'true';
      b.setAttribute('aria-expanded', String(!abierto));
      $('#compost-mas').hidden = abierto;
      break;
    }
    default:
  }
});

document.addEventListener('input', (e) => {
  if (e.target.id !== 'q') return;
  estado.consulta = e.target.value;
  pintarZona();
});

document.addEventListener('submit', (e) => {
  if (e.target.id !== 'form-buscar') return;
  e.preventDefault();
  enviarBusqueda();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Tab') {
    const caja = $('#capa-fuente .hoja') ?? $('#capa-menu .menu');
    if (caja) {
      const f = $$('a[href], button:not([tabindex="-1"]), input, [tabindex="0"]', caja).filter((n) => n.getClientRects().length);
      if (!f.length) return;
      const primero = f[0], ultimo = f[f.length - 1];
      if (!caja.contains(document.activeElement)) { e.preventDefault(); primero.focus(); }
      else if (e.shiftKey && document.activeElement === primero) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primero.focus(); }
    }
    return;
  }
  if (e.key !== 'Escape') return;
  const r = parsear();
  if (r.flags.has('fuente')) quitarBandera('fuente');
  else if (r.flags.has('menu')) quitarBandera('menu');
});

window.addEventListener('popstate', () => {
  if (history.state == null) history.replaceState({ i: 0 }, '', location.href);
  evitarFoco = false;
  render();
});

window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); estado.instalar = e; });

/** "Sigue más abajo ↓" en el inicio cuando las tarjetas no entran enteras sobre la base. */
function pistaVista() {
  const p = $('#sigue-vista'), v = el.vista;
  if (!p) return;
  const actualizar = () => {
    p.hidden = !(el.app.dataset.modo === 'inicio' && !$('#resultado') && v.scrollHeight - v.scrollTop - v.clientHeight > 6);
  };
  if (!v.dataset.pista) {
    v.dataset.pista = '1';
    v.addEventListener('scroll', actualizar, { passive: true });
    window.addEventListener('resize', actualizar);
  }
  requestAnimationFrame(actualizar);
  setTimeout(actualizar, 700);
}

/** "Sigue más abajo ↓" cuando el resultado no entra entero. */
function pistaResultado() {
  const cuerpo = $('#resultado .res-cuerpo'), pista = $('#resultado .sigue');
  if (!cuerpo || !pista || cuerpo.dataset.pista) return;
  cuerpo.dataset.pista = '1';
  const actualizar = () => { pista.hidden = cuerpo.scrollHeight - cuerpo.scrollTop - cuerpo.clientHeight < 6; };
  cuerpo.addEventListener('scroll', actualizar, { passive: true });
  requestAnimationFrame(actualizar);
  setTimeout(actualizar, 500);
}

// Teclado y tamaño de letra
function ajustarVisor() {
  const vv = window.visualViewport;
  const letra = parseFloat(getComputedStyle(document.documentElement).fontSize);
  document.body.classList.toggle('letra-grande', letra >= 22);
  if (!vv) return;
  el.app.style.setProperty('--alto', `${Math.round(vv.height)}px`);
  el.app.style.transform = vv.offsetTop > 0 ? `translateY(${vv.offsetTop}px)` : '';
  ajustarVisor.max = Math.max(ajustarVisor.max ?? 0, window.innerHeight, vv.height);
  document.body.classList.toggle('teclado', vv.height < ajustarVisor.max * 0.78 && document.activeElement?.id === 'q');
}
window.visualViewport?.addEventListener('resize', ajustarVisor);
window.visualViewport?.addEventListener('scroll', ajustarVisor);
window.addEventListener('resize', ajustarVisor);
document.addEventListener('focusin', (e) => {
  if (e.target.id === 'q') setTimeout(() => { ajustarVisor(); e.target.scrollIntoView({ block: 'center' }); }, 250);
});
document.addEventListener('focusout', (e) => {
  if (e.target.id === 'q') setTimeout(() => document.body.classList.remove('teclado'), 100);
});

// ----------------------------------------------------------------- carga

async function cargar() {
  estado.carga = 'cargando';
  if (!estado.paquete) pintarZona();
  try {
    const pedido = window.__paquete ?? fetch('datos/paquete.json');
    window.__paquete = null;
    const resp = await pedido;
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const json = await resp.json();
    estado.paquete = new Paquete(json);
    estado.buscador = new Buscador(estado.paquete);
    estado.carga = 'listo';
  } catch (e) {
    console.warn('No pude cargar las reglas:', e);
    estado.carga = 'error';
  }
  estado.claveVista = null;
  render();
  evitarFoco = false;
  if (estado.carga === 'error' && estado.reintento) $('[data-accion="reintentar"]')?.focus();
  estado.reintento = false;
}

// ---------------------------------------------------------------- arranque

if (history.state == null) history.replaceState({ i: 0 }, '', location.hash || '#/');
pintarBase();
ajustarVisor();
render();
cargar();

if ('serviceWorker' in navigator) {
  // Si ya había un service worker, una versión nueva que toma el control recarga la página
  // una sola vez (así nunca se mezcla HTML nuevo con JS viejo). En la primera visita no.
  const habiaControlador = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!habiaControlador || history.state?.recargado) return;
    history.replaceState({ ...history.state, recargado: true }, '', location.href);
    location.reload();
  });
  window.addEventListener('load', () => {
    if (history.state?.recargado) {
      setTimeout(() => history.replaceState({ ...history.state, recargado: undefined }, '', location.href), 4000);
    }
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
      .then((registro) => registro?.update())
      .catch((e) => console.warn('Sin funcionamiento offline:', e));
  });
}
