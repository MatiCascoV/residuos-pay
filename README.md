# Clasificá Paysandú (versión web)

Herramienta de la **Intendencia de Paysandú · UGACC** para ayudar a los vecinos a clasificar los residuos del hogar: en qué tacho va cada cosa (verde, el de valorizables, o negro, el de mezclados) y qué hacer con lo que no va en ninguno.

Se abre en el navegador del celular, sin instalar nada desde una tienda.

**https://maticascov.github.io/clasifica-paysandu/**

## Cómo se usa

- Escribí qué tenés en la mano (por ejemplo "cepillo de dientes") o explorá por tipo.
- Contestá las preguntas: la web te dice en qué tacho va y qué hacer.
- El botón "atrás" del celular vuelve un paso. Cada ficha y cada respuesta tiene su propio enlace, así que se pueden compartir.
- Funciona sin conexión después de la primera visita y se puede agregar a la pantalla de inicio (menú del navegador, "Agregar a la pantalla de inicio" o "Instalar").
- No guarda nada de lo que hacés ni de lo que buscás: sin cookies, sin analíticas, sin pedir datos personales, sin cámara ni ubicación.

## Cómo está hecha

HTML, CSS y JavaScript moderno (módulos ES), sin framework y sin paso de compilación. Lo que ves en el repositorio es lo que se publica.

```
index.html              página única
css/estilos.css         sistema visual (todo en rem: respeta el tamaño de letra)
js/dominio.js           lógica: motor del árbol de preguntas y buscador (sin DOM)
js/arranque.js          empieza a bajar el paquete
js/app.js               pantallas, rutas (hash) y accesibilidad
js/dibujos.js           tachos, octógono e íconos en SVG
js/objetos.js           dibujos de los objetos
datos/paquete.json      el contenido de las reglas
fuentes/                tipografías en woff2 (subconjunto latín) y sus licencias
iconos/, manifest.webmanifest, sw.js    instalación y funcionamiento sin conexión
herramientas/           validador, pruebas y generador de íconos (no se publican)
```

Peso aproximado: unos 75 KB en la primera carga (con gzip) y unos 140 KB en total, contando el contenido y todo lo que se guarda para usar sin conexión.

## Actualizar el contenido

La web no lee el paquete de contenido completo: usa una copia reducida con solo los campos que necesita para mostrar (lista blanca). Quedan afuera las notas, los orígenes, las referencias y los estados de revisión interna. Para actualizarla:

1. Con el paquete de contenido a mano, corré:
   `node herramientas/paquete-publico.mjs ruta/al/paquete.json`
   Eso escribe `datos/paquete.json` (lista blanca de campos, minificado). Necesita Node 18 o más y no tiene dependencias.
2. Corré el validador: `node herramientas/validar.mjs`. Verifica que el paquete carga, que todas las referencias existen y que todos los caminos del árbol terminan en un resultado.
3. Subí el cambio a `main`. El workflow vuelve a validar y publica solo.

Lo único de revisión que se publica es el aviso "Esta respuesta está en revisión" en las respuestas marcadas, y si falta la información de dónde llevar algo. Si la web llega a usar un campo nuevo, hay que sumarlo a la lista de `herramientas/paquete-publico.mjs`.

Los celulares que ya tienen la web guardada reciben el contenido nuevo la próxima vez que la abren (se muestra lo guardado al instante y se baja la versión nueva en segundo plano).

## Probar en local

```
python -m http.server 8000
```

y abrir http://localhost:8000. El service worker funciona en `localhost` sin HTTPS.

Pruebas automáticas:

```
node herramientas/validar.mjs
node herramientas/pruebas-dominio.mjs
pip install playwright && python -m playwright install chromium
python herramientas/probar.py
```

`probar.py` abre la web en un Chromium a 360×640 y verifica: carga sin errores, recorrido del asistente, botón atrás, búsqueda, funcionamiento sin conexión, letra y zoom al 200 %, táctiles de 48 px, contraste y peso transferido.

## Publicación

El workflow `.github/workflows/pages.yml` corre en cada push a `main`: valida el paquete, arma el sitio sin las herramientas ni este README y lo despliega a GitHub Pages con las acciones oficiales. En la configuración del repositorio, Pages tiene que estar en **Source: GitHub Actions**.

Todas las rutas son relativas, así que la web vive bien bajo `/clasifica-paysandu/`.

## Licencia

El código de este repositorio es MIT (ver [`LICENSE`](LICENSE)). Las tipografías tienen su propia licencia, la SIL Open Font License 1.1 (ver abajo). Las reglas de clasificación son un borrador en revisión y pueden cambiar.

## Licencias de las tipografías

Las dos tipografías se redistribuyen en woff2 con subconjunto latín, bajo la **SIL Open Font License 1.1**. El texto completo está en `fuentes/`.

- **B612**, © 2012 The B612 Project Authors (https://github.com/polarsys/b612). Licencia: [`fuentes/OFL-B612.txt`](fuentes/OFL-B612.txt).
- **Overpass**, © 2021 The Overpass Project Authors (https://github.com/RedHatOfficial/Overpass). Licencia: [`fuentes/OFL-Overpass.txt`](fuentes/OFL-Overpass.txt).

Los tachos, los dibujos de objetos y los íconos son dibujos propios del proyecto.
