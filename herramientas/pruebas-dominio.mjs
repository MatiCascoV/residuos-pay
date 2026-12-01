#!/usr/bin/env node
// Pruebas chicas de la lógica (sin navegador). Corre en el workflow de publicación.
//   node herramientas/pruebas-dominio.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { Paquete, Buscador, normalizar, siguiente, distanciaDeEdicion } from '../js/dominio.js';

const aqui = dirname(fileURLToPath(import.meta.url));
const p = new Paquete(JSON.parse(readFileSync(resolve(aqui, '../datos/paquete.json'), 'utf8')));
const b = new Buscador(p);
let fallas = 0;
const igual = (nombre, real, esperado) => {
  const ok = JSON.stringify(real) === JSON.stringify(esperado);
  if (!ok) { fallas++; console.error(`FALLA ${nombre}: ${JSON.stringify(real)} (esperado ${JSON.stringify(esperado)})`); }
};

igual('normalizar', normalizar('  Ñandú  PAPÉL   '), 'nandu papel');
igual('distancia', [distanciaDeEdicion('casa', 'caza'), distanciaDeEdicion('ab', 'ba'), distanciaDeEdicion('', 'abc')], [1, 1, 3]);
igual('menos de 2 letras', b.buscar('a'), []);
igual('sin coincidencias', b.buscar('zzzzzz'), []);
igual('cepillo de dientes', b.buscar('cepillo de dientes').map((c) => c.residuo.id), ['cepillo-dientes']);
igual('tipeo "boteya" llega a botella', b.buscar('boteya').some((c) => c.residuo.id === 'botella-plastico'), true);
igual('"caja" no trae el tetra por "vino en caja"', b.buscar('caja').some((c) => c.residuo.id === 'tetra'), false);

const botella = (r) => { const x = siguiente(p, 'botella-plastico', r); return x.tipo === 'resultado' ? [x.tipoResultado, x.titular] : x.tipo; };
igual('botella limpia y seca', botella(['no', 'si']), ['verde', 'Tu botella va en el tacho verde']);
igual('botella sucia', botella(['no', 'no'])[0], 'negro');
igual('botella con químico', botella(['si']), ['ninguno', 'Esta botella no va en ningún tacho']);
igual('botella "no sé"', botella(['no-se'])[0], 'duda');
igual('primera pregunta', botella([]), 'pregunta');
let lanzo = false;
try { siguiente(p, 'botella-plastico', ['no', 'si', 'si']); } catch { lanzo = true; }
igual('sobran respuestas', lanzo, true);

if (fallas) { console.error(`${fallas} prueba(s) fallaron`); process.exit(1); }
console.log('Lógica OK');
