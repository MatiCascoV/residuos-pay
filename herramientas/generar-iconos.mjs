#!/usr/bin/env node
// Genera iconos/icono.svg (y la variante con margen para íconos "maskable")
// con los mismos tachos de la web. Los PNG salen de herramientas/iconos_png.py.
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { tachoSVG } from '../js/dibujos.js';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
mkdirSync(resolve(raiz, 'iconos'), { recursive: true });

// Contenido interno de un tacho (sin el <svg> exterior)
const interior = (lado) => tachoSVG(lado).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');

function icono(escala, redondeado) {
  const w = 100 * escala, h = 120 * escala;
  const x0 = 256 - w - 10, x1 = 256 + 10;
  const base = 326; // el piso
  const y = base - 118 * escala;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<rect width="512" height="512" fill="#F3F2EE"${redondeado ? ' rx="96"' : ''}/>
<g transform="translate(${x0} ${y}) scale(${escala})">${interior('negro')}</g>
<g transform="translate(${x1} ${y}) scale(${escala})">${interior('verde')}</g>
<rect x="${x0}" y="${base}" width="${w}" height="22" fill="#17191A"/>
<rect x="${x1}" y="${base}" width="${w}" height="22" fill="#1C6A39"/>
</svg>
`;
}

writeFileSync(resolve(raiz, 'iconos/icono.svg'), icono(1.7, true));
writeFileSync(resolve(raiz, 'iconos/icono-maskable.svg'), icono(1.5, false));
console.log('Íconos SVG generados en iconos/');
