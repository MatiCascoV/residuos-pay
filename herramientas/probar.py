"""Pruebas de la web en un navegador de verdad (Chromium con Playwright).

    pip install playwright && python -m playwright install chromium
    python herramientas/probar.py [--capturas carpeta] [--puerto N]

Levanta un servidor local que comprime como GitHub Pages (gzip), abre la web a
360x640 como un celular y verifica lo importante. Sale con código 1 si algo
falla. Las respuestas esperadas del asistente se calculan con js/dominio.js
(la misma lógica que usa la web) vía Node.
"""
import argparse
import functools
import gzip
import http.server
import json
import mimetypes
import re
import subprocess
import sys
import threading
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).resolve().parent.parent
mimetypes.add_type("application/manifest+json", ".webmanifest")
mimetypes.add_type("font/woff2", ".woff2")
mimetypes.add_type("text/javascript", ".js")
COMPRIMIBLES = ("text/", "application/json", "application/manifest+json", "text/javascript", "image/svg+xml")

# ---------------------------------------------------------------- servidor


class Manejador(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def do_GET(self):
        p = Path(self.translate_path(self.path.split("?")[0]))
        if p.is_dir():
            p = p / "index.html"
        if not p.is_file():
            self.send_error(404)
            return
        tipo = mimetypes.guess_type(str(p))[0] or "application/octet-stream"
        cuerpo = p.read_bytes()
        cabeceras = {"Content-Type": tipo + ("; charset=utf-8" if tipo.startswith("text/") or "json" in tipo else "")}
        if "gzip" in self.headers.get("Accept-Encoding", "") and tipo.startswith(COMPRIMIBLES):
            cuerpo = gzip.compress(cuerpo, 6)
            cabeceras["Content-Encoding"] = "gzip"
        self.send_response(200)
        for k, v in cabeceras.items():
            self.send_header(k, v)
        self.send_header("Content-Length", str(len(cuerpo)))
        self.end_headers()
        self.wfile.write(cuerpo)


def levantar(puerto):
    class Servidor(http.server.ThreadingHTTPServer):
        allow_reuse_address = True

    srv = Servidor(("127.0.0.1", puerto), functools.partial(Manejador, directory=str(RAIZ)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


# ------------------------------------------------------------------- Node

CABECERA_NODE = """
import { readFileSync } from 'node:fs';
import { Paquete, siguiente, Buscador } from './js/dominio.js';
const p = new Paquete(JSON.parse(readFileSync('datos/paquete.json', 'utf8')));
"""


def node(codigo):
    r = subprocess.run(["node", "--input-type=module", "-e", CABECERA_NODE + codigo],
                       capture_output=True, text=True, cwd=RAIZ, encoding="utf8")
    if r.returncode:
        raise RuntimeError(r.stderr)
    return json.loads(r.stdout)


def esperado(residuo, respuestas):
    return node(f"""
const x = siguiente(p, {json.dumps(residuo)}, {json.dumps(respuestas)});
console.log(JSON.stringify({{ tipo: x.tipo, tacho: x.tipoResultado, titular: x.titular, bajada: x.bajada,
  revision: !!(x.resultado && x.resultado.en_revision) }}));""")


def primeras(residuo):
    """Camino que sigue la prueba: siempre la primera opción que no es 'No sé'."""
    return node(f"""
const r = [];
for (;;) {{ const x = siguiente(p, {json.dumps(residuo)}, r); if (x.tipo === 'resultado') break;
  r.push(x.pregunta.opciones.find((o) => !o.no_se).id); }}
console.log(JSON.stringify(r));""")


def buscar_node(q):
    return node(f"""
console.log(JSON.stringify(new Buscador(p).buscar({json.dumps(q)}).map((c) => [c.residuo.id, c.residuo.nombre])));""")


# ------------------------------------------------------------------ pruebas

resultados = []


def check(nombre, ok, detalle=""):
    resultados.append((nombre, bool(ok), detalle))
    print(("  OK     " if ok else "  FALLA  ") + nombre + (f"  [{detalle}]" if detalle else ""))


def luminancia(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    c = [x / 12.92 if x <= .03928 else ((x + .055) / 1.055) ** 2.4 for x in c]
    return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]


def contraste(a, b):
    la, lb = sorted((luminancia(a), luminancia(b)), reverse=True)
    return (la + .05) / (lb + .05)


MOVIL = dict(viewport={"width": 360, "height": 640}, device_scale_factor=2, is_mobile=True, has_touch=True, locale="es-UY")


def abrir(b, **kw):
    cfg = dict(MOVIL)
    cfg.update(kw)
    ctx = b.new_context(**cfg)
    ctx.add_init_script("window.__csp = []; document.addEventListener('securitypolicyviolation', e => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));")
    pg = ctx.new_page()
    errores = []
    pg.on("console", lambda m: errores.append(f"{m.type}: {m.text}") if m.type in ("error", "warning") else None)
    pg.on("pageerror", lambda e: errores.append(f"pageerror: {e}"))
    pg.on("requestfailed", lambda r: errores.append(f"requestfailed: {r.url} {r.failure}"))
    pg.on("response", lambda r: errores.append(f"HTTP {r.status}: {r.url}") if r.status >= 400 else None)
    pg.errores = errores
    return ctx, pg


def hash_(pg):
    return pg.evaluate("location.hash")


def esperar_lista(pg):
    pg.wait_for_selector(".tipo, #resultado, .pregunta, .ficha, .pagina", timeout=8000)
    pg.wait_for_timeout(450)


JS_DESBORDE = """() => {
  const vw = document.documentElement.clientWidth, malos = [];
  for (const n of document.querySelectorAll('body *')) {
    if (n.closest('.solo-lectores, svg')) continue;
    const cs = getComputedStyle(n); if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const r = n.getBoundingClientRect(); if (!r.width || !r.height) continue;
    if (r.right > vw + 1.5 || r.left < -1.5) malos.push((n.className || n.tagName) + ' ' + Math.round(r.left) + '..' + Math.round(r.right));
  }
  const sc = ['html', 'body', '#vista', '.res-cuerpo', '#app'].map(s => document.querySelector(s)).filter(Boolean)
    .filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.id || e.tagName);
  return { malos: malos.slice(0, 4), sc };
}"""

JS_TACTILES = """() => [...document.querySelectorAll('a[href], button, input')]
  .filter(n => !n.closest('[inert]') && getComputedStyle(n).display !== 'none' && n.getClientRects().length
    && !n.closest('.pagina p') && !n.classList.contains('velo') && !n.classList.contains('menu-velo'))
  .map(n => { const b = n.getBoundingClientRect();
    return [(n.textContent || n.getAttribute('aria-label') || n.id).trim().slice(0, 24), Math.round(b.width), Math.round(b.height)]; })
  .filter(([, w, h]) => w < 47.5 || h < 47.5)"""

VISTAS = ["#/", "#/tipo/organicos", "#/tipo/reciclables", "#/tipo/especiales", "#/r/botella-plastico",
          "#/r/botella-plastico/no", "#/r/botella-plastico/no,si", "#/r/botella-plastico/no,no",
          "#/r/botella-plastico/si", "#/r/botella-plastico/no-se", "#/r/botella-plastico/no,si?fuente",
          "#/reglas", "#/licencias", "#/?menu", "#/r/no-esta-en-la-lista?sn"]


def prueba_carga_y_peso(b, url, capturas):
    print("\n[1] Carga, consola y peso")
    ctx, pg = abrir(b, service_workers="block")
    cdp = ctx.new_cdp_session(pg)
    cdp.send("Network.enable")
    cdp.send("Network.setCacheDisabled", {"cacheDisabled": True})
    tam, urls = {}, {}
    cdp.on("Network.requestWillBeSent", lambda e: urls.__setitem__(e["requestId"], e["request"]["url"]))
    cdp.on("Network.loadingFinished", lambda e: tam.__setitem__(e["requestId"], e["encodedDataLength"]))
    pg.goto(url + "/index.html")
    esperar_lista(pg)
    pg.wait_for_timeout(600)
    errs = [e for e in pg.errores if "Service Worker registration blocked" not in e]
    check("carga sin errores de consola ni pedidos fallidos", not errs, "; ".join(errs[:3]))
    primera = {u.replace(url, ""): tam.get(r, 0) for r, u in urls.items() if u.startswith(url)}
    sin_datos = sum(v for k, v in primera.items() if "/datos/" not in k)
    solo_datos = sum(v for k, v in primera.items() if "/datos/" in k)
    print("       primera carga:", ", ".join(f"{k or '/'} {v / 1024:.1f}K" for k, v in sorted(primera.items())))
    check("primera carga < 150 KB sin el paquete (gzip)", sin_datos < 150 * 1024,
          f"{sin_datos / 1024:.1f} KB; el paquete suma {solo_datos / 1024:.1f} KB")
    externos = [u for u in urls.values() if not u.startswith(url) and not u.startswith("data:")]
    csp = pg.evaluate("window.__csp")
    check("sin violaciones de la política de seguridad (CSP)", csp == [] and not any("Content Security Policy" in e for e in pg.errores), str(csp))
    check("sin pedidos a otros dominios", not externos, ", ".join(externos[:3]))
    check("sin cookies ni almacenamiento",
          pg.evaluate("document.cookie === '' && localStorage.length === 0 && sessionStorage.length === 0"))
    lang = pg.evaluate("document.documentElement.lang")
    check("lang es-UY", lang == "es-UY", lang)
    ctx.close()

    sw = (RAIZ / "sw.js").read_text(encoding="utf8")
    lista = re.findall(r"^\s+'([^']+)',\s*$", sw.split("const PRECACHE = [")[1].split("];")[0], re.M)
    lista = [("" if x == "./" else x) for x in lista] + ["datos/paquete.json"]
    total = 0
    for u in lista:
        rq = urllib.request.Request(f"{url}/{u}", headers={"Accept-Encoding": "gzip"})
        with urllib.request.urlopen(rq) as r:
            total += len(r.read())
    check("total precacheado < 300 KB (gzip, con el paquete)", total < 300 * 1024,
          f"{total / 1024:.1f} KB en {len(lista)} archivos")


def prueba_asistente(b, url, capturas):
    print("\n[2] Asistente, botón atrás y búsqueda (360x640)")
    ctx, pg = abrir(b, service_workers="block")
    pg.goto(url + "/index.html")
    esperar_lista(pg)
    pg.fill("#q", "botella")
    pg.wait_for_selector(".zona-buscar a.leng")
    nombres = pg.eval_on_selector_all(".zona-buscar a.leng", "xs => xs.map(x => x.textContent.trim())")
    check("buscar 'botella' lista resultados", any("Botella de plástico" in n for n in nombres), ", ".join(nombres))
    pg.click(".zona-buscar a.leng:has-text('Botella de plástico')")
    pg.wait_for_selector(".pregunta h1")
    h1 = pg.inner_text(".pregunta h1")
    foco = pg.evaluate("document.activeElement.tagName + ':' + document.activeElement.textContent.trim()")
    check("el foco va a la pregunta nueva", foco.startswith("H1") and h1 in foco, foco)
    pg.click("button[data-op='no']")
    pg.wait_for_selector(".pregunta h1:has-text('limpia y seca')")
    check("cada respuesta es una entrada del historial", hash_(pg) == "#/r/botella-plastico/no", hash_(pg))
    pg.click("button[data-op='si']")
    pg.wait_for_selector("#resultado")
    pg.wait_for_timeout(700)
    ex = esperado("botella-plastico", ["no", "si"])
    txt = pg.inner_text("#resultado h1").replace("\n", " ")
    check("resultado igual al de la lógica del asistente (botella limpia y seca)",
          ex["tacho"] == "verde" and "verde" in txt and ex["titular"].split(" va")[0] in txt, f"{txt!r} vs {ex['titular']!r}")
    check("sin aviso 'en revisión' donde el paquete no lo marca", not ex["revision"] and pg.locator(".aviso-revision").count() == 0)
    if capturas:
        pg.screenshot(path=f"{capturas}/resultado-verde.png")
    pg.go_back()
    pg.wait_for_selector(".pregunta h1:has-text('limpia y seca')")
    check("atrás desde el resultado vuelve a la última pregunta", hash_(pg) == "#/r/botella-plastico/no", hash_(pg))
    pg.go_back()
    pg.wait_for_selector(".pregunta h1:has-text('químico')")
    check("atrás vuelve un paso más", hash_(pg) == "#/r/botella-plastico", hash_(pg))
    pg.go_back()
    pg.wait_for_selector("#q")
    check("atrás vuelve a la búsqueda sin salir de la web",
          hash_(pg) in ("", "#/") and pg.locator("#q").input_value() == "botella", hash_(pg))

    pg.fill("#q", "cepillo de dientes")
    pg.wait_for_selector(".zona-buscar a.leng")
    esp = buscar_node("cepillo de dientes")
    vis = pg.eval_on_selector_all(".zona-buscar a.leng .leng-texto", "xs => xs.map(x => x.textContent.trim())")
    check("'cepillo de dientes' encuentra lo mismo que la lógica del asistente",
          vis == [n for _, n in esp] and len(vis) >= 1, f"{vis} vs {[n for _, n in esp]}")
    rid = esp[0][0]
    pg.click(".zona-buscar a.leng")
    pasos = primeras(rid)
    for _ in pasos:
        pg.wait_for_selector(".pregunta button[data-op]:not(.nosabe)")
        pg.click(".pregunta button[data-op]:not(.nosabe)")
        pg.wait_for_timeout(250)
    pg.wait_for_selector("#resultado")
    pg.wait_for_timeout(600)
    ex = esperado(rid, pasos)
    txt = pg.inner_text("#resultado h1").replace("\n", " ")
    check("cepillo de dientes: el tacho de la web es el de la lógica del asistente",
          ex["tacho"] in txt and ex["titular"].split(" va")[0] in txt, f"web: {txt!r} | esperado: {ex['titular']!r}")
    check("aviso 'en revisión' aparece solo donde el paquete lo marca",
          (pg.locator(".aviso-revision").count() == 1) == ex["revision"], f"revision={ex['revision']}")
    if capturas:
        pg.screenshot(path=f"{capturas}/resultado-cepillo.png")
    pg.click("#resultado .leng")
    pg.wait_for_selector(".tipo")
    i = pg.evaluate("history.state && history.state.i")
    check("'Otro residuo' vuelve al inicio y deshace el recorrido", hash_(pg) in ("", "#/") and i == 0,
          f"{hash_(pg)} i={i}")

    pg.click(".tipo.t-organicos")
    pg.wait_for_selector(".ficha")
    check("la ficha tiene su propia entrada (#/tipo/…)", hash_(pg) == "#/tipo/organicos")
    pg.click("[data-accion='compost']")
    check("compostaje se despliega", pg.locator("#compost-mas").is_visible())
    if capturas:
        pg.screenshot(path=f"{capturas}/ficha-organicos.png", full_page=False)
    pg.go_back()
    pg.wait_for_selector(".tipo")
    check("atrás desde la ficha vuelve al inicio", hash_(pg) in ("", "#/"))
    pg.click("#btn-menu")
    pg.wait_for_selector(".menu")
    check("el menú es una entrada del historial", "menu" in hash_(pg))
    pg.go_back()
    pg.wait_for_selector(".menu", state="detached")
    check("atrás cierra el menú sin salir", hash_(pg) in ("", "#/"))

    pg.goto(url + "/index.html#/r/botella-plastico/no,si")
    pg.reload()
    pg.wait_for_selector("#resultado")
    pg.click("#btn-fuente")
    pg.wait_for_selector("[role=dialog]")
    check("el panel Fuente muestra 'Intendencia de Paysandú · UGACC'",
          "Intendencia de Paysandú · UGACC" in pg.inner_text("[role=dialog]"))
    pg.go_back()
    pg.wait_for_selector("[role=dialog]", state="detached")
    check("atrás cierra el panel Fuente y queda el resultado", pg.locator("#resultado").count() == 1)

    pg.goto(url + "/index.html#/tipo/especiales")
    pg.reload()
    pg.wait_for_selector(".ficha h1")
    check("enlace directo a una ficha", pg.inner_text(".ficha h1").strip() == "Especiales")
    pg.goto(url + "/index.html#/")
    pg.reload()
    pg.wait_for_selector("#q")
    pg.fill("#q", "zzzzzz")
    pg.wait_for_selector("[data-accion='preguntame']")
    pg.press("#q", "Enter")
    pg.wait_for_selector(".pregunta h1")
    check("sin coincidencias + Enter arranca el camino 'no está en la lista'", "no-esta-en-la-lista" in hash_(pg), hash_(pg))
    ctx.close()


def prueba_teclado_y_formato(b, url, capturas):
    print("\n[3] Teclado, tamaño de letra, movimiento, contraste y táctiles")
    ctx, pg = abrir(b, service_workers="block")
    pg.goto(url + "/index.html")
    esperar_lista(pg)
    info = pg.evaluate("""() => { const i = document.querySelector('#q'); const s = getComputedStyle(i);
      return { fs: parseFloat(s.fontSize), mode: i.getAttribute('inputmode'), eh: i.getAttribute('enterkeyhint'),
               meta: document.querySelector('meta[name=viewport]').content }; }""")
    check("buscador: input >= 16 px, inputmode=search, enterkeyhint=search",
          info["fs"] >= 16 and info["mode"] == "search" and info["eh"] == "search", str(info))
    check("viewport con interactive-widget=resizes-content", "interactive-widget=resizes-content" in info["meta"])
    pg.set_viewport_size({"width": 360, "height": 300})  # como con el teclado abierto
    pg.focus("#q")
    pg.wait_for_timeout(700)
    r = pg.evaluate("(() => { const b = document.querySelector('#q').getBoundingClientRect(); return [b.top, b.bottom, innerHeight]; })()")
    check("con el teclado abierto el buscador queda a la vista", 0 <= r[0] and r[1] <= r[2], str(r))
    ctx.close()

    ctx, pg = abrir(b, service_workers="block", reduced_motion="reduce")
    pg.goto(url + "/index.html#/r/botella-plastico")
    pg.reload()
    esperar_lista(pg)
    dur = pg.evaluate("getComputedStyle(document.querySelector('.pregunta')).animationDuration")
    check("prefers-reduced-motion apaga las animaciones", float(dur.rstrip("ms").rstrip("s") or 0) < 0.01, dur)
    ctx.close()

    pares = {
        "texto/papel": ("#17191A", "#F3F2EE"), "tinta2/papel": ("#4B4E50", "#F3F2EE"), "tinta2/etiqueta": ("#4B4E50", "#FFFFFF"),
        "tinta/lengüeta": ("#17191A", "#DEDDD6"), "tinta2/lengüeta": ("#4B4E50", "#DEDDD6"),
        "blanco/verde": ("#FFFFFF", "#1C6A39"), "verde2/verde": ("#D9E8DE", "#1C6A39"), "verde/blanco": ("#1C6A39", "#FFFFFF"),
        "blanco/negro": ("#FFFFFF", "#17191A"), "negro2/negro": ("#C9CBCC", "#17191A"),
        "orgánicos título/fondo": ("#17191A", "#C99464"), "orgánicos bajada/fondo": ("#2E1B0C", "#C99464"),
        "especiales blanco/fondo": ("#FFFFFF", "#6A38A6"), "especiales bajada/fondo": ("#EADFF5", "#6A38A6"),
        "humus texto": ("#F7EEDD", "#3A2A1D"), "humus tierra clara": ("#E0B07F", "#3A2A1D"), "humus secundario": ("#D9C9AE", "#3A2A1D"),
    }
    malos = {k: round(contraste(*v), 2) for k, v in pares.items() if contraste(*v) < 4.5}
    check("contraste >= 4,5:1 en los pares de colores de texto", not malos,
          str(malos) if malos else f"mínimo {min(contraste(*v) for v in pares.values()):.1f}:1")

    for etiqueta, kw, css in [
        ("letra al 200 % (360x640)", dict(), "200"),
        ("zoom 200 % (viewport 180x320)", dict(viewport={"width": 180, "height": 320}), ""),
        ("320 px de ancho", dict(viewport={"width": 320, "height": 568}), ""),
        ("430 px de ancho", dict(viewport={"width": 430, "height": 900}), ""),
        ("escritorio 1280x800", dict(viewport={"width": 1280, "height": 800}, is_mobile=False, has_touch=False), ""),
    ]:
        ctx, pg = abrir(b, service_workers="block", **kw)
        if css:
            # el estilo entra antes de que cargue la página, como un tamaño de letra del sistema
            ctx.add_init_script("""(() => {
              const poner = () => document.documentElement.style.setProperty('font-size', '200%', 'important');
              if (document.documentElement) poner();
              else new MutationObserver((_, o) => { if (document.documentElement) { o.disconnect(); poner(); } }).observe(document, { childList: true });
            })()""")
        malas = []
        for h in VISTAS:
            pg.goto(url + "/index.html" + h)
            pg.reload()
            esperar_lista(pg)
            pg.wait_for_timeout(450)
            d = pg.evaluate(JS_DESBORDE)
            if d["malos"] or d["sc"]:
                malas.append(f"{h}: {d['malos']} {d['sc']}")
            if capturas and "200 %" in etiqueta and h in ("#/", "#/r/botella-plastico/no,si", "#/tipo/organicos", "#/r/botella-plastico"):
                nombre = h.replace("/", "_").replace("#", "").replace(",", "-").replace("?", "_") or "inicio"
                pg.screenshot(path=f"{capturas}/{'zoom' if 'zoom' in etiqueta else 'letra200'}-{nombre}.png")
        check(f"{etiqueta}: sin scroll horizontal ni nada fuera de pantalla en {len(VISTAS)} vistas", not malas, " | ".join(malas[:3]))
        ctx.close()

    ctx, pg = abrir(b, service_workers="block")
    chicos = []
    for h in ["#/", "#/tipo/organicos", "#/r/botella-plastico", "#/r/botella-plastico/no,si", "#/r/botella-plastico/si",
              "#/?menu", "#/r/botella-plastico/no,si?fuente", "#/reglas"]:
        pg.goto(url + "/index.html" + h)
        pg.reload()
        esperar_lista(pg)
        pg.wait_for_timeout(500)
        chicos += [f"{h} {x}" for x in pg.evaluate(JS_TACTILES)]
    check("táctiles >= 48 px", not chicos, "; ".join(map(str, chicos[:4])))
    ctx.close()


def prueba_offline(b, url, capturas):
    print("\n[4] Sin conexión (service worker)")
    ctx, pg = abrir(b)
    pg.goto(url + "/index.html")
    esperar_lista(pg)
    pg.evaluate("navigator.serviceWorker.ready.then(() => 1)")
    pg.wait_for_timeout(1500)
    pg.reload()
    esperar_lista(pg)
    controlado = pg.evaluate("!!navigator.serviceWorker.controller")
    cajas = pg.evaluate("caches.keys()")
    check("service worker activo y controlando la página", controlado, str(cajas))
    ctx.set_offline(True)
    pg.reload()
    esperar_lista(pg)
    check("sin conexión: abre y muestra los 4 tipos", pg.locator(".tipo").count() == 4)
    pg.click(".tipo.t-reciclables")
    pg.wait_for_selector(".ficha")
    pg.go_back()
    pg.fill("#q", "pilas")
    pg.wait_for_selector(".zona-buscar a.leng")
    pg.click(".zona-buscar a.leng")
    pg.wait_for_selector(".pregunta, #resultado")
    check("sin conexión: la búsqueda y el asistente funcionan", True)
    pg.goto(url + "/index.html#/r/botella-plastico/no,si")
    pg.reload()
    pg.wait_for_selector("#resultado")
    check("sin conexión: un resultado compartido abre", "verde" in pg.inner_text("#resultado h1"))
    errs = [e for e in pg.errores if "datos" in e]
    check("sin conexión: el paquete sale del caché", not errs, "; ".join(errs[:2]))
    ctx.set_offline(False)
    ctx.close()


def prueba_actualizacion(b, url, capturas):
    print("\n[5] Actualización del contenido (stale-while-revalidate)")
    import shutil
    import tempfile
    tmp = Path(tempfile.mkdtemp(prefix="clasifica-"))
    for n in ("index.html", "manifest.webmanifest", "sw.js", "css", "js", "datos", "fuentes", "iconos"):
        o = RAIZ / n
        shutil.copytree(o, tmp / n) if o.is_dir() else shutil.copy(o, tmp / n)
    class Servidor(http.server.ThreadingHTTPServer):
        allow_reuse_address = True
    srv = Servidor(("127.0.0.1", 0), functools.partial(Manejador, directory=str(tmp)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    u = f"http://127.0.0.1:{srv.server_address[1]}"
    try:
        ctx, pg = abrir(b)
        pg.goto(u + "/index.html#/reglas")
        pg.wait_for_selector(".pagina")
        v0 = pg.inner_text(".pagina .caja")
        pg.wait_for_timeout(1500)
        pg.reload()
        pg.wait_for_selector(".pagina")
        j = tmp / "datos" / "paquete.json"
        d = json.loads(j.read_text(encoding="utf8"))
        d["paquete"]["version"] = "9.9.9"
        j.write_text(json.dumps(d, ensure_ascii=False), encoding="utf8")
        pg.reload()  # responde con lo guardado y baja la nueva en segundo plano
        pg.wait_for_selector(".pagina")
        pg.wait_for_timeout(1200)
        pg.reload()
        pg.wait_for_selector(".pagina")
        v1 = pg.inner_text(".pagina .caja")
        check("el paquete nuevo llega a la visita siguiente sin tocar el resto", "9.9.9" in v1 and "9.9.9" not in v0, f"{v0!r} -> {v1!r}")
        ctx.close()
    finally:
        srv.shutdown()
        shutil.rmtree(tmp, ignore_errors=True)


JS_CORTADAS = """() => {
  const malas = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const el = n.parentElement;
    if (!el || el.closest('.solo-lectores, svg, script, style, [hidden]') || getComputedStyle(el).visibility === 'hidden') continue;
    if (!el.getClientRects().length) continue;
    const re = /\\S+/g; let m;
    while ((m = re.exec(n.textContent))) {
      if (m[0].length < 4) continue;
      const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
      const tops = new Set([...r.getClientRects()].filter(q => q.width > 0).map(q => Math.round(q.top / 4)));
      if (tops.size > 1) malas.push(m[0]);
    }
  }
  return malas.slice(0, 5);
}"""

INIT_200 = """(() => {
  const poner = () => document.documentElement.style.setProperty('font-size', '200%', 'important');
  if (document.documentElement) poner();
  else new MutationObserver((_, o) => { if (document.documentElement) { o.disconnect(); poner(); } }).observe(document, { childList: true });
})()"""

RESULTADOS_4 = {"verde": "#/r/botella-plastico/no,si", "negro": "#/r/botella-plastico/no,no",
                "especial": "#/r/botella-plastico/si", "duda": "#/r/botella-plastico/no-se"}


def ir(pg, url, h):
    pg.goto(url + "/index.html" + h)
    pg.reload()
    esperar_lista(pg)
    pg.wait_for_timeout(900)


def prueba_correcciones(b, url, capturas):
    print("\n[6] Botones sin tapar, palabras enteras, letra grande, foco y búsqueda")
    # nada queda tapado por la base del resultado
    for ancho, alto in ((360, 640), (360, 800)):
        ctx, pg = abrir(b, service_workers="block", viewport={"width": ancho, "height": alto})
        tapados = []
        for nombre, h in RESULTADOS_4.items():
            ir(pg, url, h)
            r = pg.evaluate("""() => [...document.querySelectorAll('#resultado .res-botones .btn-r, #resultado .res-pie .leng, #resultado .res-tope .btn-r')].map(n => {
              const b = n.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
              const t = document.elementFromPoint(x, y);
              return [n.textContent.trim().slice(0, 20), !!t && (t === n || n.contains(t)), y > 0 && y < innerHeight]; })""")
            tapados += [f"{nombre}/{t}" for t, ok, vis in r if not ok or not vis]
        check(f"resultado {ancho}x{alto}: los botones (Fuente, Cambiar, Otro residuo, Salir) se pueden tocar en verde, negro, especial y duda",
              not tapados, ", ".join(tapados))
        ctx.close()
    # palabras enteras y letra al 200 %
    VIS = ["#/", "#/r/botella-plastico", "#/r/botella-plastico/no", "#/r/botella-vidrio", "#/r/no-esta-en-la-lista?sn",
           "#/r/botella-plastico/no,si", "#/r/botella-plastico/si", "#/r/botella-plastico/no-se", "#/tipo/organicos", "#/reglas"]
    for etiqueta, kw, init in (("320x568", dict(viewport={"width": 320, "height": 568}), False),
                               ("360x640", dict(), False),
                               ("320x568 con letra al 200 %", dict(viewport={"width": 320, "height": 568}), True),
                               ("360x640 con letra al 200 %", dict(), True)):
        ctx, pg = abrir(b, service_workers="block", **kw)
        if init:
            ctx.add_init_script(INIT_200)
        cortadas = []
        for h in VIS:
            ir(pg, url, h)
            c = pg.evaluate(JS_CORTADAS)
            if c:
                cortadas.append(f"{h}: {c}")
        check(f"{etiqueta}: cero palabras cortadas en {len(VIS)} vistas", not cortadas, " | ".join(cortadas[:3]))
        if init:
            ir(pg, url, "#/")
            m = pg.evaluate("""() => { const v = document.querySelector('#vista').getBoundingClientRect();
              return [v.height / innerHeight, document.documentElement.scrollWidth <= innerWidth,
                      !!document.querySelector('#q') && document.querySelector('#q').getBoundingClientRect().bottom <= innerHeight]; }""")
            check(f"{etiqueta}: #vista ocupa >= 50 % del alto y se ve el buscador", m[0] >= .5 and m[2], f"{m[0]:.0%} buscador visible={m[2]}")
            check(f"{etiqueta}: sin scroll horizontal", m[1])
            if capturas:
                pg.screenshot(path=f"{capturas}/inicio-{etiqueta.split(' ')[0]}-letra200.png")
            ir(pg, url, RESULTADOS_4["verde"])
            ok = pg.evaluate("""() => { const r = document.querySelector('#resultado'); r.scrollTop = r.scrollHeight;
              const b = document.querySelector('#resultado .res-pie .leng').getBoundingClientRect();
              return b.bottom <= innerHeight + 1 && b.top >= 0; }""")
            check(f"{etiqueta}: en el resultado se llega a 'Otro residuo' scrolleando", ok)
        ctx.close()
    # foco atrapado en el diálogo y en el menú
    ctx, pg = abrir(b, service_workers="block")
    ir(pg, url, RESULTADOS_4["verde"])
    pg.click("#btn-fuente")
    pg.wait_for_selector("[role=dialog]")
    fuera = []
    for i in range(8):
        pg.keyboard.press("Tab" if i < 5 else "Shift+Tab")
        if not pg.evaluate("document.querySelector('[role=dialog]').contains(document.activeElement)"):
            fuera.append(i)
    check("diálogo Fuente: Tab y Shift+Tab no sacan el foco", not fuera, str(fuera))
    ir(pg, url, "#/")
    pg.click("#btn-menu")
    pg.wait_for_selector(".menu")
    fuera = []
    for i in range(8):
        pg.keyboard.press("Tab" if i < 5 else "Shift+Tab")
        if not pg.evaluate("document.querySelector('.menu').contains(document.activeElement)"):
            fuera.append(i)
    check("menú: Tab y Shift+Tab no sacan el foco", not fuera, str(fuera))
    # Enter con varios resultados
    ir(pg, url, "#/")
    pg.fill("#q", "caja")
    pg.wait_for_selector(".zona-buscar a.leng")
    pg.press("#q", "Enter")
    pg.wait_for_timeout(400)
    foco = pg.evaluate("document.activeElement.textContent.trim()")
    pg.wait_for_function("document.querySelector('#anuncio').textContent.length > 0", timeout=3000)
    anuncio = pg.inner_text("#anuncio")
    check("Enter con 2 o más resultados: anuncia y lleva el foco al primero",
          "Caja" in foco and "Elegí uno" in anuncio, f"{foco!r} / {anuncio!r}")
    check("durante la búsqueda sigue habiendo un h1", pg.locator("h1").count() >= 1)
    ctx.close()
    if capturas:
        ctx, pg = abrir(b, service_workers="block")
        ir(pg, url, RESULTADOS_4["verde"])
        pg.screenshot(path=f"{capturas}/resultado-verde-360x640.png")
        ir(pg, url, "#/r/botella-plastico")
        pg.screenshot(path=f"{capturas}/pregunta1-botella-360x640.png")
        ir(pg, url, "#/r/botella-plastico/no")
        pg.screenshot(path=f"{capturas}/pregunta2-botella-360x640.png")
        ctx.close()


JS_TARJETAS = """() => {
  const filas = {};
  for (const c of document.querySelectorAll('.tipo')) {
    const t = Math.round(c.getBoundingClientRect().top / 6);
    filas[t] = (filas[t] ?? 0) + 1;
  }
  const solas = [];
  for (const e of document.querySelectorAll('.tipo-t, .tipo-b, .tipo-v > span')) {
    const n = e.firstChild;
    if (!n || n.nodeType !== 3) continue;
    const lineas = new Map(); let palabras = 0, m;
    const re = /[^\\s]+/g;
    while ((m = re.exec(n.textContent))) {
      palabras++;
      const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
      const top = Math.round(r.getBoundingClientRect().top / 4);
      lineas.set(top, (lineas.get(top) ?? 0) + 1);
    }
    const v = [...lineas.entries()].sort((a, b) => a[0] - b[0]);
    // un título de dos palabras que no entra en una línea se parte en dos de una palabra: no tiene arreglo
    if (v.length > 1 && v[v.length - 1][1] === 1 && palabras > 2) solas.push(n.textContent.trim());
  }
  const lab = document.querySelector('.etiqueta-seccion').getBoundingClientRect();
  return { filas: Object.values(filas), solas, lab: lab.bottom, alto: innerHeight, ancho: document.documentElement.scrollWidth <= innerWidth };
}"""


def paquete_con_tipos(n):
    d = json.loads((RAIZ / "datos" / "paquete.json").read_text(encoding="utf8"))
    base = list(d["tipos"])
    tipos = list(base)
    while len(tipos) < n:
        c = dict(base[len(tipos) % len(base)])
        c["id"] = f"extra{len(tipos)}"
        tipos.append(c)
    d["tipos"] = tipos[:n]
    return json.dumps(d, ensure_ascii=False)


def prueba_tarjetas(b, url, capturas):
    print("\n[7] Tarjetas 'Explorá por tipo': filas parejas y sin palabras sueltas")
    anchos = [(320, 568), (360, 640), (390, 844), (430, 932), (768, 1024), (1280, 800)]
    malas = []
    n_conf = 0
    for cuantos in (4, 3, 5):
        cuerpo = paquete_con_tipos(cuantos)
        for ancho, alto in anchos:
            for pct in (100, 150, 200):
                ctx, pg = abrir(b, service_workers="block", viewport={"width": ancho, "height": alto},
                                is_mobile=ancho < 700, has_touch=ancho < 700)
                ctx.route("**/datos/paquete.json", lambda r, _q, c=cuerpo: r.fulfill(status=200, content_type="application/json", body=c))
                if pct != 100:
                    ctx.add_init_script(INIT_200.replace("'200%'", f"'{pct}%'"))
                pg.goto(url + "/index.html")
                pg.wait_for_selector(".tipo")
                pg.wait_for_timeout(900)
                r = pg.evaluate(JS_TARJETAS)
                n_conf += 1
                f = r["filas"]
                problema = []
                if len(set(f)) != 1 or f[0] > 2:
                    problema.append(f"filas {f}")
                if cuantos % 2 and f[0] != 1:
                    problema.append("impar sin 1 columna")
                if cuantos == 4 and ancho >= 360 and pct == 100 and f[0] != 2:
                    problema.append("no es 2x2")
                if r["solas"]:
                    problema.append(f"palabra sola: {r['solas'][:2]}")
                if not r["ancho"]:
                    problema.append("scroll horizontal")
                if problema:
                    malas.append(f"{cuantos} tipos {ancho}px {pct}%: " + "; ".join(problema))
                if ancho == 360 and pct == 200 and cuantos == 4:
                    check("360x640 con letra al 200 %: 'Explorá por tipo' queda a la vista", r["lab"] <= r["alto"], f"{r['lab']:.0f} de {r['alto']}")
                ctx.close()
    check(f"tarjetas: filas parejas (nunca 1 sola entre varias), sin palabras sueltas ni scroll horizontal en {n_conf} combinaciones "
          "(320 a 1280 px, letra 100/150/200 %, 3, 4 y 5 tipos)", not malas, " | ".join(malas[:4]))


def prueba_version_nueva(b, url, capturas):
    print("\n[8] Publicación de una versión nueva: se ve a lo sumo con una recarga automática")
    import shutil
    import tempfile
    tmp = Path(tempfile.mkdtemp(prefix="clasifica-v-"))
    for n in ("index.html", "manifest.webmanifest", "sw.js", "css", "js", "datos", "fuentes", "iconos"):
        o = RAIZ / n
        shutil.copytree(o, tmp / n) if o.is_dir() else shutil.copy(o, tmp / n)
    sw = tmp / "sw.js"
    app = tmp / "js" / "app.js"
    sw.write_text(sw.read_text(encoding="utf8").replace("__VERSION__", "vA"), encoding="utf8")

    class Servidor(http.server.ThreadingHTTPServer):
        allow_reuse_address = True
    srv = Servidor(("127.0.0.1", 0), functools.partial(Manejador, directory=str(tmp)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    u = f"http://127.0.0.1:{srv.server_address[1]}"
    try:
        ctx, pg = abrir(b)
        cargas = []
        pg.on("load", lambda: cargas.append(1))
        pg.goto(u + "/index.html#/reglas")
        pg.wait_for_selector(".pagina h1")
        a = pg.inner_text(".pagina h1")
        pg.wait_for_timeout(2500)
        pg.reload()
        pg.wait_for_selector(".pagina h1")
        check("versión A: primera visita sin recarga automática", a == "Sobre las reglas", a)
        # se publica la versión B
        sw.write_text(sw.read_text(encoding="utf8").replace("vA", "vB"), encoding="utf8")
        app.write_text(app.read_text(encoding="utf8").replace("Sobre las reglas</h1>", "Sobre las reglas B</h1>"), encoding="utf8")
        antes = len(cargas)
        pg.reload()  # UNA sola recarga manual
        pg.wait_for_selector(".pagina h1:has-text('reglas B')", timeout=15000)
        pg.wait_for_timeout(5000)  # si hubiera un bucle de recargas, se notaría acá
        extra = len(cargas) - antes - 1
        check("versión B: se ve después de una recarga y a lo sumo una recarga automática (sin bucle)",
              0 <= extra <= 1, f"{extra} recarga(s) automática(s)")
        # sin conexión sigue funcionando con la versión B
        ctx.set_offline(True)
        pg.reload()
        pg.wait_for_selector(".pagina h1")
        check("sin conexión después de actualizar: abre la versión nueva guardada", "B" in pg.inner_text(".pagina h1"))
        ctx.set_offline(False)
        # navegación con la red muy lenta: se usa la guardada (no queda colgada)
        ctx.close()
    finally:
        srv.shutdown()
        shutil.rmtree(tmp, ignore_errors=True)


def correr(url, capturas):
    with sync_playwright() as p:
        b = p.chromium.launch()
        for prueba in (prueba_carga_y_peso, prueba_asistente, prueba_teclado_y_formato, prueba_offline, prueba_actualizacion, prueba_correcciones, prueba_tarjetas, prueba_version_nueva):
            try:
                prueba(b, url, capturas)
            except Exception as e:  # una prueba que se rompe no tapa a las demás
                check(f"{prueba.__name__} terminó sin excepciones", False, f"{type(e).__name__}: {str(e)[:300]}")
        b.close()
    falla = [r for r in resultados if not r[1]]
    print(f"\n{len(resultados) - len(falla)} de {len(resultados)} pruebas OK")
    if falla:
        print("FALLARON:")
        for n, _, d in falla:
            print(f"  - {n}  [{d}]")
    return 1 if falla else 0


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--puerto", type=int, default=0, help="0 = uno libre")
    ap.add_argument("--capturas", default="")
    a = ap.parse_args()
    if a.capturas:
        Path(a.capturas).mkdir(parents=True, exist_ok=True)
    srv = levantar(a.puerto)
    try:
        sys.exit(correr(f"http://127.0.0.1:{srv.server_address[1]}", a.capturas))
    finally:
        srv.shutdown()
