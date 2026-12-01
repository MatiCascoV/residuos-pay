// Lógica del asistente: texto, paquete, motor del árbol y buscador.
// Es una traducción fiel de la lógica de la app de Android: mismas respuestas
// para los mismos caminos. No toca el documento ni el navegador, así que se
// puede probar en Node (herramientas/validar.mjs).

const SIN_TILDE = {
  'á': 'a', 'à': 'a', 'â': 'a', 'ä': 'a', 'ã': 'a',
  'é': 'e', 'è': 'e', 'ê': 'e', 'ë': 'e',
  'í': 'i', 'ì': 'i', 'î': 'i', 'ï': 'i',
  'ó': 'o', 'ò': 'o', 'ô': 'o', 'ö': 'o', 'õ': 'o',
  'ú': 'u', 'ù': 'u', 'û': 'u', 'ü': 'u',
  'ñ': 'n', 'ç': 'c',
};

/** Minúsculas, sin tildes, "ñ" = "n" y espacios colapsados. */
export function normalizar(texto) {
  let s = '';
  for (const c of texto.toLowerCase()) s += SIN_TILDE[c] ?? c;
  return s.replace(/\s+/g, ' ').trim();
}

// ---------------------------------------------------------------- paquete

export const TIPOS_RESULTADO = ['verde', 'negro', 'ninguno', 'duda'];
const ESQUEMA_SOPORTADO = 1;

/** Envuelve el JSON del paquete con índices por id. Lanza Error si algo no cierra. */
export class Paquete {
  constructor(json) {
    const mayor = parseInt(String(json.esquema_version).split('.')[0], 10);
    if (mayor !== ESQUEMA_SOPORTADO) {
      throw new Error(`Versión de esquema ${json.esquema_version} no soportada`);
    }
    this.info = json.paquete;
    this.textos = json.textos;
    this.tipos = json.tipos;
    this.residuos = json.residuos;
    this.preguntas = json.preguntas;
    this.resultados = json.resultados;
    this.reglas = json.reglas;
    this._residuo = new Map(this.residuos.map((r) => [r.id, r]));
    this._pregunta = new Map(this.preguntas.map((p) => [p.id, p]));
    this._resultado = new Map(this.resultados.map((r) => [r.id, r]));
    this._regla = new Map(this.reglas.map((r) => [r.id, r]));
    this._tipo = new Map(this.tipos.map((t) => [t.id, t]));
  }

  residuo(id) { return this._residuo.get(id) ?? fallo(`No existe el residuo "${id}".`); }
  pregunta(id) { return this._pregunta.get(id) ?? fallo(`No existe la pregunta "${id}".`); }
  resultado(id) { return this._resultado.get(id) ?? fallo(`No existe el resultado "${id}".`); }
  regla(id) { return this._regla.get(id) ?? fallo(`No existe la regla "${id}".`); }
  tipo(id) { return this._tipo.get(id) ?? fallo(`No existe el tipo "${id}".`); }
  hayResiduo(id) { return this._residuo.has(id); }
  hayTipo(id) { return this._tipo.has(id); }

  /** Residuos que se pueden buscar y elegir. */
  get catalogo() { return this.residuos.filter((r) => r.en_catalogo); }

  /** El camino "no está en la lista" (único residuo con en_catalogo: false). */
  get residuoGeneral() { return this.residuos.find((r) => !r.en_catalogo); }

  /** Fecha como se muestra: 24/11/2026. */
  get fechaLegible() {
    const p = String(this.info.fecha).split('-');
    return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : this.info.fecha;
  }
}

function fallo(mensaje) { throw new Error(mensaje); }

export function opcionPorId(pregunta, opcionId) {
  return pregunta.opciones.find((o) => o.id === opcionId)
    ?? fallo(`La pregunta "${pregunta.id}" no tiene la opción "${opcionId}".`);
}

// ------------------------------------------------------------------ motor

/**
 * Dado el residuo elegido y las opciones ya contestadas (ids, en orden),
 * devuelve { tipo: 'pregunta', pregunta } o { tipo: 'resultado', ...armado }.
 * Lanza Error si una respuesta no corresponde o si sobran respuestas.
 */
export function siguiente(paquete, residuoId, respuestas = []) {
  const residuo = paquete.residuo(residuoId);
  let destino = residuo.inicio;
  let contestadas = 0;
  for (const opcionId of respuestas) {
    const preguntaId = destino.pregunta;
    if (preguntaId == null) {
      fallo(`Sobran respuestas: "${residuoId}" ya llegó a un resultado antes de "${opcionId}".`);
    }
    destino = opcionPorId(paquete.pregunta(preguntaId), opcionId).destino;
    contestadas++;
  }
  if (destino.pregunta != null) {
    return { tipo: 'pregunta', pregunta: paquete.pregunta(destino.pregunta) };
  }
  let resultadoId;
  if (destino.resultado_directo != null) {
    resultadoId = destino.resultado_directo;
  } else {
    resultadoId = residuo.resultados[destino.resultado];
    if (resultadoId == null) {
      fallo(`El residuo "${residuoId}" no dice qué resultado mostrar para "${destino.resultado}".`);
    }
  }
  const resultado = paquete.resultado(resultadoId);
  const [titular, bajada] = armarTitular(paquete, residuo, resultado);
  return {
    tipo: 'resultado',
    residuo,
    tipoResultado: resultado.tipo,
    resultado,
    regla: paquete.regla(resultado.regla),
    titular,
    bajada,
    rotuloDondeLlevarlo: armarPlantilla(paquete.textos.rotulo_donde_llevarlo, residuo, 'posesivo'),
    preguntasContestadas: contestadas,
  };
}

/** [titular, bajada] del resultado para ese residuo (con género y número). */
export function armarTitular(paquete, residuo, resultado) {
  const base = paquete.textos.titulares[resultado.tipo];
  const forma = resultado.forma_titular ?? base.forma;
  return [
    armarPlantilla(base.titular, residuo, forma),
    armarPlantilla(resultado.bajada ?? base.bajada, residuo, forma),
  ];
}

function reemplazar(texto, buscado, por) { return texto.split(buscado).join(por); }

/** Rellena {Tu}, {nombre}, {va} y {lo}. */
export function armarPlantilla(plantilla, residuo, forma) {
  let masculino = residuo.genero === 'm';
  let plural = residuo.numero === 'plural';
  let texto = plantilla;
  if (residuo.sujeto_fijo != null) {
    texto = reemplazar(texto, '{Tu} {nombre}', residuo.sujeto_fijo);
    masculino = true;
    plural = false;
  }
  let tu;
  if (forma === 'posesivo') {
    tu = plural ? 'Tus' : 'Tu';
  } else if (!plural) {
    tu = masculino ? 'Este' : 'Esta';
  } else {
    tu = masculino ? 'Estos' : 'Estas';
  }
  const lo = !plural ? (masculino ? 'lo' : 'la') : (masculino ? 'los' : 'las');
  texto = reemplazar(texto, '{nombre}', residuo.nombre_titular ?? '');
  texto = reemplazar(texto, '{Tu}', tu);
  texto = reemplazar(texto, '{va}', plural ? 'van' : 'va');
  return reemplazar(texto, '{lo}', lo);
}

// --------------------------------------------------------------- buscador

export const MINIMO_LETRAS = 2;
const NIVEL = { nombreExacto: 0, sinonimoExacto: 1, empieza: 2, contiene: 3, tipeo: 4 };

/** 4 a 7 letras: 1 error. 8 o más: 2. Menos de 4: ninguno. */
export function toleranciaDeTipeo(q) {
  const n = q.length;
  if (n >= 8) return 2;
  if (n >= 4) return 1;
  return 0;
}

const fonetica = (s) => s.split('ll').join('y').split('v').join('b');

/** Damerau-Levenshtein (optimal string alignment). */
export function distanciaDeEdicion(a, b) {
  if (a === b) return 0;
  const n = a.length, m = b.length;
  if (n === 0) return m;
  if (m === 0) return n;
  const d = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = 0; i <= n; i++) d[i][0] = i;
  for (let j = 0; j <= m; j++) d[0][j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const costo = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + costo);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, d[i - 2][j - 2] + 1);
      }
      d[i][j] = v;
    }
  }
  return d[n][m];
}

function cercano(termino, q, tolerancia) {
  const fq = fonetica(q);
  const candidatos = new Set([termino, ...termino.split(' ')]);
  for (const c of candidatos) {
    const fc = fonetica(c);
    if (Math.abs(fc.length - fq.length) > tolerancia) continue;
    if (distanciaDeEdicion(fc, fq) <= tolerancia) return true;
  }
  return false;
}

function comparar(a, b) { return a < b ? -1 : a > b ? 1 : 0; }

export class Buscador {
  constructor(paquete) {
    this.items = paquete.catalogo.map((r) => ({
      residuo: r,
      nombres: new Set([normalizar(r.nombre), ...(r.atajo != null ? [normalizar(r.atajo)] : [])]),
      sinonimos: new Set((r.sinonimos ?? []).map(normalizar)),
    }));
  }

  mejor(item, q) {
    if (item.nombres.has(q)) return NIVEL.nombreExacto;
    if (item.sinonimos.has(q)) return NIVEL.sinonimoExacto;
    const terminos = [...item.nombres, ...item.sinonimos];
    if (terminos.some((t) => t.startsWith(q))) return NIVEL.empieza;
    if (terminos.some((t) => t.includes(q))) return NIVEL.contiene;
    const tol = toleranciaDeTipeo(q);
    if (tol > 0 && terminos.some((t) => cercano(t, q, tol))) return NIVEL.tipeo;
    return null;
  }

  /**
   * Coincidencias ordenadas ({ residuo, relevancia }). Lista vacía = menos de
   * 2 letras o sin coincidencias. Si hay buenas (igual o "empieza con") se
   * muestran solo esas; "contiene" solo si no hubo mejores; tipeo solo si no
   * hubo nada.
   */
  buscar(consulta) {
    const q = normalizar(consulta);
    if (q.length < MINIMO_LETRAS) return [];
    const porNivel = [[], [], [], [], []];
    for (const item of this.items) {
      const rel = this.mejor(item, q);
      if (rel != null) porNivel[rel].push({ residuo: item.residuo, relevancia: rel });
    }
    const ordenar = (lista) => [...lista].sort((a, b) =>
      (a.relevancia - b.relevancia) || comparar(normalizar(a.residuo.nombre), normalizar(b.residuo.nombre)));
    const buenas = [...porNivel[0], ...porNivel[1], ...porNivel[2]];
    if (buenas.length) return ordenar(buenas);
    if (porNivel[3].length) return ordenar(porNivel[3]);
    return ordenar(porNivel[4]);
  }
}

// ------------------------------------------------------------ recorrido

/**
 * Todos los caminos del árbol de un residuo, para el validador y las pruebas.
 * Devuelve [{ respuestas: [...], resultadoId }].
 */
export function recorrerTodo(paquete, residuoId) {
  const salida = [];
  const vistas = (respuestas) => {
    const paso = siguiente(paquete, residuoId, respuestas);
    if (paso.tipo === 'resultado') {
      salida.push({ respuestas, resultadoId: paso.resultado.id });
      return;
    }
    if (respuestas.length > 40) fallo(`"${residuoId}": el árbol no termina (ciclo).`);
    for (const o of paso.pregunta.opciones) vistas([...respuestas, o.id]);
  };
  vistas([]);
  return salida;
}
