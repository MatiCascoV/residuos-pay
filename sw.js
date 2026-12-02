// Service worker de Clasificá Paysandú.
// - Todo lo que es de la web (HTML, CSS, JS, fuentes, íconos) se precachea en la
//   primera visita en una caché con versión: cache primero.
// - El contenido (datos/) usa "stale-while-revalidate": se responde al toque con
//   lo guardado y en segundo plano se baja la versión nueva para la próxima vez.
// La versión se pisa en el despliegue (ver .github/workflows/pages.yml).

const VERSION = '__VERSION__';
const CACHE_WEB = `clasifica-web-${VERSION}`;
const CACHE_DATOS = 'clasifica-datos';
const ALCANCE = new URL(self.registration.scope).pathname;

const PRECACHE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/estilos.css',
  'js/arranque.js',
  'js/app.js',
  'js/dominio.js',
  'js/dibujos.js',
  'js/objetos.js',
  'fuentes/B612-Regular.woff2',
  'fuentes/B612-Bold.woff2',
  'fuentes/Overpass-Bold.woff2',
  'fuentes/Overpass-ExtraBold.woff2',
  'fuentes/Overpass-Black.woff2',
  'fuentes/OFL-B612.txt',
  'fuentes/OFL-Overpass.txt',
  'iconos/icono.svg',
  'iconos/icono-192.png',
  'iconos/icono-512.png',
  'iconos/icono-maskable-512.png',
  'iconos/apple-touch-icon.png',
];
const DATOS = ['datos/paquete.json'];

self.addEventListener('install', (evento) => {
  evento.waitUntil((async () => {
    const web = await caches.open(CACHE_WEB);
    // cache: 'reload' evita que el caché HTTP del navegador cuele archivos viejos
    await web.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' })));
    const datos = await caches.open(CACHE_DATOS);
    await Promise.all(DATOS.map(async (u) => {
      const r = await fetch(new Request(u, { cache: 'reload' }));
      if (r.ok) await datos.put(u, r);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil((async () => {
    const nombres = await caches.keys();
    await Promise.all(nombres
      .filter((n) => n.startsWith('clasifica-web-') && n !== CACHE_WEB)
      .map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (evento) => {
  const pedido = evento.request;
  if (pedido.method !== 'GET') return;
  const url = new URL(pedido.url);
  // solo lo que está dentro del alcance de esta web
  if (url.origin !== self.location.origin || !url.pathname.startsWith(ALCANCE)) return;
  // la clave del caché no lleva ?query ni #hash
  const clave = new Request(url.origin + url.pathname);

  if (url.pathname.includes('/datos/')) {
    evento.respondWith(staleWhileRevalidate(pedido, clave, evento));
    return;
  }
  if (pedido.mode === 'navigate') {
    evento.respondWith(redPrimero(pedido, evento));
    return;
  }
  evento.respondWith(cachePrimero(pedido, clave));
});

const ESPERA_RED_MS = 3000;

// Las páginas (index.html) van por la red primero: después de una publicación la primera
// visita ya trae el HTML nuevo. Sin red, o si tarda más de ESPERA_RED_MS, se usa la guardada.
async function redPrimero(pedido, evento) {
  const cache = await caches.open(CACHE_WEB);
  const claveIndex = new Request(new URL('index.html', self.registration.scope).href);
  const bajada = fetch(pedido).then((red) => {
    if (red.ok && red.type === 'basic') cache.put(claveIndex, red.clone());
    return red;
  });
  evento.waitUntil(bajada.catch(() => {}));
  const espera = new Promise((resolver) => setTimeout(() => resolver(null), ESPERA_RED_MS));
  const red = await Promise.race([bajada.catch(() => null), espera]);
  if (red) return red;
  return (await cache.match(claveIndex)) ?? bajada;
}

async function cachePrimero(pedido, clave) {
  const cache = await caches.open(CACHE_WEB);
  const guardado = await cache.match(clave);
  if (guardado) return guardado;
  try {
    const red = await fetch(pedido);
    if (red.ok && red.type === 'basic') cache.put(clave, red.clone());
    return red;
  } catch (e) {
    // sin conexión y sin copia: si pedían una página, se devuelve la principal
    if (pedido.mode === 'navigate') {
      const inicio = await cache.match(new Request(new URL('index.html', self.registration.scope).href));
      if (inicio) return inicio;
    }
    throw e;
  }
}

async function staleWhileRevalidate(pedido, clave, evento) {
  const cache = await caches.open(CACHE_DATOS);
  const guardado = await cache.match(clave);
  const actualizar = fetch(pedido).then((red) => {
    if (red.ok && red.type === 'basic') cache.put(clave, red.clone());
    return red;
  });
  if (guardado) {
    // se responde ya con lo guardado; la actualización sigue en segundo plano
    evento.waitUntil(actualizar.catch(() => {}));
    return guardado;
  }
  return actualizar;
}
