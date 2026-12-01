// Service worker de Clasificá Paysandú.
// - Todo lo que es de la web (HTML, CSS, JS, fuentes, íconos) se precachea en la
//   primera visita en una caché con versión: cache primero.
// - El contenido (datos/) usa "stale-while-revalidate": se responde al toque con
//   lo guardado y en segundo plano se baja la versión nueva para la próxima vez.
// La versión se pisa en el despliegue (ver .github/workflows/pages.yml).

const VERSION = '__VERSION__';
const CACHE_WEB = `clasifica-web-${VERSION}`;
const CACHE_DATOS = 'clasifica-datos';

const PRECACHE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/estilos.css',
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
  if (url.origin !== self.location.origin) return;

  if (url.pathname.includes('/datos/')) {
    evento.respondWith(staleWhileRevalidate(pedido, evento));
    return;
  }
  evento.respondWith(cachePrimero(pedido));
});

async function cachePrimero(pedido) {
  const cache = await caches.open(CACHE_WEB);
  // la URL con ?v=… o #hash cae en el mismo archivo
  const guardado = await cache.match(pedido, { ignoreSearch: true });
  if (guardado) return guardado;
  try {
    const red = await fetch(pedido);
    if (red.ok) cache.put(pedido, red.clone());
    return red;
  } catch (e) {
    // sin conexión y sin copia: si pedían una página, se devuelve la principal
    if (pedido.mode === 'navigate') {
      const inicio = await cache.match('index.html');
      if (inicio) return inicio;
    }
    throw e;
  }
}

async function staleWhileRevalidate(pedido, evento) {
  const cache = await caches.open(CACHE_DATOS);
  const guardado = await cache.match(pedido, { ignoreSearch: true });
  const actualizar = fetch(pedido).then((red) => {
    if (red.ok) cache.put(pedido, red.clone());
    return red;
  });
  if (guardado) {
    // se responde ya con lo guardado; la actualización sigue en segundo plano
    evento.waitUntil(actualizar.catch(() => {}));
    return guardado;
  }
  return actualizar;
}
