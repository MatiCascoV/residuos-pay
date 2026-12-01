#!/usr/bin/env node
// Validador del paquete de contenido. Sin dependencias: solo Node 18 o más.
//
//   node herramientas/validar.mjs [ruta/al/paquete.json]
//
// Verifica que el paquete carga, que todas las referencias existen y que todos
// los caminos del árbol de cada residuo terminan en un resultado. Sale con
// código 1 si algo falla (el workflow de publicación corta ahí).

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { Paquete, TIPOS_RESULTADO, recorrerTodo, siguiente } from '../js/dominio.js';

const aqui = dirname(fileURLToPath(import.meta.url));
const ruta = resolve(process.argv[2] ?? resolve(aqui, '../datos/paquete.json'));
const errores = [];
const err = (m) => errores.push(m);

let json;
try {
  json = JSON.parse(readFileSync(ruta, 'utf8'));
} catch (e) {
  console.error(`No pude leer ${ruta}: ${e.message}`);
  process.exit(1);
}

let p;
try {
  p = new Paquete(json);
} catch (e) {
  console.error(`El paquete no carga: ${e.message}`);
  process.exit(1);
}

// ids repetidos
for (const [nombre, lista] of [['residuos', p.residuos], ['preguntas', p.preguntas],
  ['resultados', p.resultados], ['reglas', p.reglas], ['tipos', p.tipos]]) {
  const vistos = new Set();
  for (const x of lista) {
    if (vistos.has(x.id)) err(`${nombre}: id repetido "${x.id}"`);
    vistos.add(x.id);
  }
}

// textos obligatorios
for (const t of TIPOS_RESULTADO) {
  const x = p.textos.titulares?.[t];
  if (!x || typeof x.titular !== 'string' || typeof x.bajada !== 'string') err(`textos.titulares.${t} incompleto`);
}
for (const k of ['rotulo_donde_llevarlo', 'pendiente_donde_llevarlo', 'residuo_sin_nombre', 'sin_coincidencias']) {
  if (typeof p.textos[k] !== 'string') err(`textos.${k} falta`);
}

// un solo residuo fuera de catálogo (el camino "no está en la lista")
const generales = p.residuos.filter((r) => !r.en_catalogo);
if (generales.length !== 1) err(`tiene que haber un solo residuo con en_catalogo:false y hay ${generales.length}`);

// referencias de tipos
for (const t of p.tipos) {
  for (const id of t.ejemplos ?? []) if (!p.hayResiduo(id)) err(`tipo "${t.id}": el ejemplo "${id}" no existe`);
}

// referencias de preguntas
for (const q of p.preguntas) {
  const ids = new Set();
  for (const o of q.opciones) {
    if (ids.has(o.id)) err(`pregunta "${q.id}": opción repetida "${o.id}"`);
    ids.add(o.id);
    const d = o.destino ?? {};
    if (d.pregunta != null && !p._pregunta.has(d.pregunta)) err(`pregunta "${q.id}" → "${o.id}": la pregunta "${d.pregunta}" no existe`);
    if (d.resultado_directo != null && !p._resultado.has(d.resultado_directo)) err(`pregunta "${q.id}" → "${o.id}": el resultado "${d.resultado_directo}" no existe`);
    if (d.resultado != null && !TIPOS_RESULTADO.includes(d.resultado)) err(`pregunta "${q.id}" → "${o.id}": tipo de resultado "${d.resultado}" desconocido`);
    if (d.pregunta == null && d.resultado == null && d.resultado_directo == null) err(`pregunta "${q.id}" → "${o.id}": destino vacío`);
  }
  if (q.opciones.filter((o) => !o.no_se).length > 4) err(`pregunta "${q.id}": más de 4 opciones`);
}

// resultados y reglas
for (const r of p.resultados) {
  if (!TIPOS_RESULTADO.includes(r.tipo)) err(`resultado "${r.id}": tipo "${r.tipo}" desconocido`);
  if (!p._regla.has(r.regla)) err(`resultado "${r.id}": la regla "${r.regla}" no existe`);
}

// todos los caminos terminan en un resultado
let caminos = 0;
for (const r of p.residuos) {
  if (r.inicio?.pregunta != null && !p._pregunta.has(r.inicio.pregunta)) {
    err(`residuo "${r.id}": la pregunta de inicio "${r.inicio.pregunta}" no existe`);
    continue;
  }
  try {
    const todos = recorrerTodo(p, r.id);
    caminos += todos.length;
    for (const c of todos) {
      const paso = siguiente(p, r.id, c.respuestas);
      if (paso.tipo !== 'resultado' || !paso.titular) err(`residuo "${r.id}" [${c.respuestas.join(' > ')}]: no termina en un resultado armado`);
    }
  } catch (e) {
    err(`residuo "${r.id}": ${e.message}`);
  }
}

if (errores.length) {
  console.error(`El paquete tiene ${errores.length} problema(s):`);
  for (const e of errores) console.error(`  - ${e}`);
  process.exit(1);
}
console.log(`Paquete OK: v${p.info.version} (${p.info.fecha}) · ${p.residuos.length} residuos, `
  + `${p.preguntas.length} preguntas, ${p.resultados.length} resultados, ${caminos} caminos que terminan en resultado.`);
