#!/usr/bin/env node
// Arma datos/paquete.json a partir del paquete de contenido,
// conservando SOLO los campos que la web usa (lista blanca) y minificado.
//
//   node herramientas/paquete-publico.mjs ruta/al/paquete.json [salida]
//
// Si la web empieza a usar un campo nuevo, hay que agregarlo acá.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const aqui = dirname(fileURLToPath(import.meta.url));
const [entrada, salida = resolve(aqui, '../datos/paquete.json')] = process.argv.slice(2);
if (!entrada) {
  console.error('Uso: node herramientas/paquete-publico.mjs <paquete.json> [salida]');
  process.exit(1);
}

const pick = (o, campos) => {
  const r = {};
  if (o == null) return o;
  for (const k of campos) if (o[k] !== undefined && o[k] !== null) r[k] = o[k];
  return r;
};
const lista = (xs, f) => (xs ?? []).map(f);
const destino = (d) => pick(d, ['pregunta', 'resultado', 'resultado_directo']);

const o = JSON.parse(readFileSync(resolve(entrada), 'utf8'));
const limpio = {
  esquema_version: o.esquema_version,
  paquete: pick(o.paquete, ['version', 'fecha']),
  textos: {
    titulares: Object.fromEntries(Object.entries(o.textos.titulares).map(([k, v]) => [k, pick(v, ['titular', 'bajada', 'forma'])])),
    ...pick(o.textos, ['rotulo_donde_llevarlo', 'pendiente_donde_llevarlo', 'residuo_sin_nombre', 'sin_coincidencias']),
  },
  tipos: lista(o.tipos, (t) => ({
    ...pick(t, ['id', 'titulo', 'bajada', 'tacho', 'que_es', 'en_que_tacho', 'nota', 'como_prepararlo', 'ejemplos']),
    ...(t.compostaje ? { compostaje: pick(t.compostaje, ['titulo', 'bajada', 'que_es', 'que_si', 'que_no', 'por_que_no', 'como_empezar', 'programa_municipal', 'pendiente']) } : {}),
  })),
  residuos: lista(o.residuos, (r) => ({
    ...pick(r, ['id', 'nombre', 'nombre_titular', 'sujeto_fijo', 'genero', 'numero', 'atajo', 'sinonimos', 'pictograma', 'frase_asistente', 'en_catalogo']),
    inicio: destino(r.inicio),
    resultados: r.resultados,
  })),
  preguntas: lista(o.preguntas, (q) => ({
    ...pick(q, ['id', 'texto', 'ayuda', 'rotulo', 'con_imagenes']),
    opciones: lista(q.opciones, (x) => ({ ...pick(x, ['id', 'texto', 'subtexto', 'pictograma', 'no_se']), destino: destino(x.destino) })),
  })),
  resultados: lista(o.resultados, (r) => ({
    ...pick(r, ['id', 'tipo', 'regla', 'eco', 'forma_titular', 'bajada', 'en_revision']),
    filas: lista(r.filas, (f) => pick(f, ['rotulo', 'texto', 'pasos', 'pendiente'])),
    // solo se publica si la información de dónde llevarlo está pendiente, no el estado de revisión
    ...(r.donde_llevarlo ? { donde_llevarlo: { pendiente: r.donde_llevarlo.estado === 'PENDIENTE', ...pick(r.donde_llevarlo, ['ubicacion', 'horario', 'como_entregar', 'mientras_tanto']) } } : {}),
  })),
  reglas: lista(o.reglas, (r) => ({
    ...pick(r, ['id', 'version', 'enunciado']),
    ...(r.fuente ? { fuente: pick(r.fuente, ['documento', 'emisor', 'ubicacion', 'fecha', 'enlace']) } : {}),
  })),
};
mkdirSync(dirname(resolve(salida)), { recursive: true });
writeFileSync(salida, JSON.stringify(limpio));
console.log(`Escrito ${salida} (${JSON.stringify(limpio).length} bytes)`);
