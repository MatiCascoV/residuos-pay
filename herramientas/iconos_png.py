"""Convierte iconos/*.svg a los PNG del manifest (usa Playwright, ya instalado para probar.py).

    python herramientas/iconos_png.py
"""
from pathlib import Path
from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).resolve().parent.parent
SALIDAS = [
    ("icono.svg", "icono-192.png", 192),
    ("icono.svg", "icono-512.png", 512),
    ("icono-maskable.svg", "icono-maskable-512.png", 512),
    ("icono-maskable.svg", "apple-touch-icon.png", 180),
]

with sync_playwright() as p:
    nav = p.chromium.launch()
    for svg, png, lado in SALIDAS:
        pag = nav.new_page(viewport={"width": lado, "height": lado})
        # se carga el SVG directo (desde about:blank el navegador bloquea file://)
        pag.goto((RAIZ / "iconos" / svg).as_uri())
        pag.evaluate(
            "l => { const s = document.documentElement; s.setAttribute('width', l); s.setAttribute('height', l); }", lado
        )
        pag.screenshot(path=str(RAIZ / "iconos" / png), omit_background=True)
        pag.close()
    nav.close()
print("PNG generados en iconos/")
