// Empieza a bajar el paquete de contenido antes de que cargue la aplicación.
window.__paquete = fetch('datos/paquete.json').catch(function () { return { ok: false, status: 0 }; });
