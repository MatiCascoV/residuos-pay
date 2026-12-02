// Dibujos propios en SVG: tachos, octógono, íconos y la jarra del compostaje.
// Los tamaños se dan por CSS (en rem).

const NEGRO = '#17191A';

/**
 * Tacho de 120 L de perfil. `lado`: 'negro' (1 ranura) o 'verde' (3 ranuras,
 * espejado). La tapa es el grupo .tapa: se abre con la clase .abierto del SVG.
 */
export function tachoSVG(lado, etiqueta = '') {
  const c = lado === 'verde' ? '#1C6A39' : NEGRO;
  const ranuras = lado === 'verde'
    ? [47, 54.5, 62].map((x) => `<rect x="${x}" y="62" width="5" height="3.4" fill="${NEGRO}"/>`).join('')
    : `<rect x="48" y="62" width="18" height="3.4" fill="${NEGRO}"/>`;
  const aria = etiqueta ? `role="img" aria-label="${etiqueta}"` : 'aria-hidden="true"';
  return `<svg class="tacho tacho-${lado}" viewBox="0 0 100 120" ${aria} focusable="false">`
    + '<ellipse cx="50" cy="118.2" rx="42" ry="2.6" fill="#17191A" fill-opacity=".16"/>'
    + `<g${lado === 'verde' ? ' transform="translate(100 0) scale(-1 1)"' : ''}>`
    + `<g class="cuerpo"><path d="M21.5 33h65L80.5 105.5q-.4 2.5-2.9 2.5H30.8q-2.5 0-2.9-2.5z" fill="${c}"/>`
    + '<path d="M25.5 50h57M27.5 92h52" fill="none" stroke="#F3F2EE" stroke-opacity=".28" stroke-width="1.6"/>'
    + '<rect x="44" y="56" width="27" height="16" fill="#fff"/>' + ranuras
    + `<rect x="8" y="46" width="19" height="9" rx="4.5" fill="${c}"/>`
    + '<rect x="12.5" y="48.7" width="10" height="3.6" rx="1.8" fill="#F3F2EE"/>'
    + `<rect x="70" y="104" width="11" height="14" rx="2" fill="${c}"/>`
    + '<circle cx="27" cy="107.5" r="10.5" fill="#17191A" stroke="#F3F2EE" stroke-width="2"/>'
    + '<circle cx="27" cy="107.5" r="3.4" fill="#8E918F"/></g>'
    + `<g class="tapa"><path d="M16.5 26.5H90a3.5 3.5 0 0 1 3.5 3.5v8.5h-6V34H12.5v-3.5a4 4 0 0 1 4-4z" fill="${c}" stroke="#F3F2EE" stroke-width="1.6" stroke-linejoin="round"/>`
    + '<path d="M25 30.3h55" fill="none" stroke="#F3F2EE" stroke-opacity=".28" stroke-width="1.4"/>'
    + '<circle cx="16" cy="29.5" r="2.2" fill="#F3F2EE"/></g></g></svg>';
}

/** Tacho en miniatura, solo contorno, del color del texto (currentColor). Decorativo. */
export function tachoMini() {
  return '<svg class="tacho-mini" viewBox="0 0 100 120" aria-hidden="true" focusable="false">'
    + '<g fill="none" stroke="currentColor" stroke-width="9" stroke-linejoin="round" stroke-linecap="round">'
    + '<path d="M21.5 33h65L80.5 105.5q-.4 2.5-2.9 2.5H30.8q-2.5 0-2.9-2.5z"/>'
    + '<path d="M14 24h72v10H14z"/><circle cx="30" cy="104" r="9"/></g></svg>';
}

/** Octógono del especial: sello blanco con doble trazo de tinta. */
export function octogonoSVG(clase = '') {
  const ext = '59.6,4 140.4,4 196,59.6 196,140.4 140.4,196 59.6,196 4,140.4 4,59.6';
  const int = '64.2,15 135.8,15 185,64.2 185,135.8 135.8,185 64.2,185 15,135.8 15,64.2';
  return `<svg class="octogono ${clase}" viewBox="0 0 200 200" aria-hidden="true" focusable="false">`
    + `<polygon points="${ext}" fill="#fff" stroke="${NEGRO}" stroke-width="7" stroke-linejoin="miter"/>`
    + `<polygon points="${int}" fill="none" stroke="${NEGRO}" stroke-width="2" stroke-linejoin="miter"/></svg>`;
}

const linea = (contenido, ancho = 1.9) =>
  `<g fill="none" stroke="currentColor" stroke-width="${ancho}" stroke-linecap="round" stroke-linejoin="round">${contenido}</g>`;
const flecha = 'M20.3 16.4Q21.9 19 18.6 19H9M11.6 16.4L9 19l2.6 2.6';

// [viewBox, markup]
const ICONOS = {
  reciclables: [24, linea(`<path d="${flecha}"/><path d="${flecha}" transform="rotate(120 12 13.2)"/><path d="${flecha}" transform="rotate(240 12 13.2)"/>`, 2.1)],
  organicos: [24, linea('<path d="M5 19.5c0-8.6 5.6-14.5 14.5-14.5 0 9-5.9 14.5-14.5 14.5z"/><path d="M5 19.5l8.5-8.5"/>', 2.1)],
  'no-reciclables': [24, linea('<path d="M10.4 8.6C7.9 10.1 6 13 6 17c0 2.6 1.4 4.5 3.5 4.5h5c2.1 0 3.5-1.9 3.5-4.5 0-4-1.9-6.9-4.4-8.4"/><path d="M10.4 8.6h3.2"/><path d="M10.6 8.6L7.6 3.8c-.3-.6.3-1.2.9-.9L12 5.6M13.4 8.6l3-4.8c.3-.6-.3-1.2-.9-.9L12 5.6"/>', 2.1)],
  especiales: [24, linea('<rect x="7" y="5.5" width="10" height="15.5" rx="1.6"/><path d="M10 3h4M12 9v4.4M9.8 11.2h4.4M9.8 17h4.4"/>', 2.1)],
  chevron: [24, linea('<path d="M9.5 6l6 6-6 6"/>')],
  derecha: [16, linea('<path d="M2 8h11M8.5 3.5L13 8l-4.5 4.5"/>', 2.4)],
  izquierda: [16, linea('<path d="M14 8H3M7.5 3.5L3 8l4.5 4.5"/>', 2.4)],
  repetir: [16, linea('<path d="M13 8a5 5 0 1 1-1.6-3.7M13 2.5v3h-3"/>', 2.3)],
  cerrar: [16, linea('<path d="M3 3l10 10M13 3L3 13"/>', 2.4)],
  menu: [16, linea('<path d="M3 4.5h10M3 8h10M3 11.5h10"/>', 2.2)],
  abajo: [16, linea('<path d="M3.5 6l4.5 4.5L12.5 6"/>', 2.4)],
  lupa: [18, linea('<circle cx="7.5" cy="7.5" r="5" stroke-width="2.2"/><path d="M11.3 11.3l5 5" stroke-width="2.6"/>')],
  info: [18, linea('<rect x="3" y="2" width="12" height="14" stroke-width="2"/><path d="M6 6h6M6 9h6M6 12h4" stroke-width="2"/>')],
  licencias: [18, linea('<path d="M9 2.5l6 3v4.5c0 3-2.4 5-6 6.2C5.4 15 3 13 3 10V5.5z" stroke-width="2"/><path d="M6.5 9l2 2 3.5-4" stroke-width="2"/>')],
  instalar: [18, linea('<path d="M9 2.5v9M5.5 8l3.5 3.5L12.5 8M3.5 14.5h11" stroke-width="2"/>')],
};

/** Ícono en línea. Hereda el color (currentColor). `rem` es el lado. */
export function icono(nombre, rem = 1.25) {
  const [vista, markup] = ICONOS[nombre] ?? ICONOS.chevron;
  return `<svg class="ico" viewBox="0 0 ${vista} ${vista}" style="width:${rem}rem;height:${rem}rem" aria-hidden="true" focusable="false">${markup}</svg>`;
}

export const tilde = (color) =>
  `<svg class="marca" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M2.5 8.5l3.5 3.5 7.5-8" fill="none" stroke="${color}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
export const cruz = (color) =>
  `<svg class="marca" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round"/></svg>`;

/** Jarra del bloque de compostaje (72x78). */
export const JARRA = '<svg class="jarra" viewBox="0 0 72 78" aria-hidden="true" focusable="false">'
  + '<path d="M36 22c0-7 3-12 9-14-1 7-4 11-9 14zM36 24c-1-6-5-9-11-9 1 6 5 9 11 9z" fill="#E0B07F"/>'
  + '<path d="M36 30v-9" stroke="#E0B07F" stroke-width="2.4" stroke-linecap="round"/>'
  + '<path d="M9 32h54l-6 42H15z" fill="#F7EEDD"/>'
  + '<path d="M10.4 40h51.2l-.9 7H11.3zM12.3 54h47.4l-.9 7H13.2z" fill="#E0B07F"/>'
  + '<path d="M11.3 47h49.4l-1 7H12.3zM13.2 61h45.6l-1.2 9H14.6z" fill="#8A6A45"/>'
  + '<path d="M9 32h54l-6 42H15z" fill="none" stroke="#F7EEDD" stroke-width="2.4" stroke-linejoin="round"/>'
  + '<path d="M5 30h62" stroke="#F7EEDD" stroke-width="3" stroke-linecap="round"/></svg>';

/** Borde irregular de la tierra, sobre el bloque de compostaje. */
export const BORDE_TIERRA = '<svg class="borde-tierra" viewBox="0 0 360 16" preserveAspectRatio="none" aria-hidden="true" focusable="false">'
  + '<path d="M0 16V9c22-6 40 2 62-3s38-5 58 1 34 3 54-2 40-4 62 2 36 3 58-2 30-3 66 3v8z" fill="#3A2A1D"/></svg>';
