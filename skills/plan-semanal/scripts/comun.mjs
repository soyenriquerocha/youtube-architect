// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// comun.mjs: biblioteca compartida de los scripts de YouTube Architect. Canon en scripts/comun/; cada skill que la usa
// lleva una copia byte a byte en su carpeta scripts/ (la deja `node scripts/sincronizar.mjs`), así cada skill corre
// sola, también después de `exportar`. No edites las copias: edita aquí y sincroniza.
//
// Solo librería estándar de Node >= 20. La única función con red es pedirYouTube (y traerCanal, que la usa): una
// llamada GET a la YouTube Data API v3 con la llave de la persona, nunca páginas de YouTube.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));

// Por qué 0.6 s: una pausa más corta suele ser respiración dentro de la frase; más larga ya separa ideas.
export const PAUSA_ORACION = 0.6;
// Por qué 3: en español «pan», «voz», «luz» son palabras de contenido; con 4 letras se perderían.
export const MIN_LETRAS_CONTENIDO = 3;
// Por qué 15 s: la API contesta en menos de un segundo; 15 s ya es una red caída, no una respuesta lenta.
export const TIEMPO_MAXIMO_MS = 15000;
// Por qué 1 reintento: un 5xx suelto de Google suele pasar al segundo intento; más reintentos solo gastan cuota.
export const REINTENTOS = 1;
// Por qué 50: es el máximo que la API devuelve por página en playlistItems y videos.
export const MAX_POR_PAGINA = 50;
const API = "https://www.googleapis.com/youtube/v3/";

// ---------- errores, argumentos y salida ----------

/** Error de uso (opción desconocida, valor faltante): el script sale con 2. */
export class ErrorDeUso extends Error {
  constructor(mensaje) { super(mensaje); this.name = "ErrorDeUso"; }
}
/** Error de datos (archivo ilegible, sin red, sin llave): el script sale con 1. */
export class ErrorDeDatos extends Error {
  constructor(mensaje) { super(mensaje); this.name = "ErrorDeDatos"; }
}

/**
 * Lee argumentos con un esquema { "--opcion": "numero" | "bandera" | "texto" | "lista" }.
 * Devuelve { op, pos }: op con claves sin «--» y en camelCase («--por-canal» → porCanal); pos con los posicionales.
 * «--help» o «-h» dejan op.ayuda = true.
 */
export function leerArgs(argv, esquema = {}) {
  const op = {};
  const pos = [];
  const clave = (a) => a.slice(2).replace(/-([a-z])/g, (_, l) => l.toUpperCase());
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--help" || a === "-h") { op.ayuda = true; continue; }
    if (!a.startsWith("--")) { pos.push(a); continue; }
    const tipo = esquema[a];
    if (!tipo) throw new ErrorDeUso(`opción desconocida: ${a}`);
    if (tipo === "bandera") { op[clave(a)] = true; continue; }
    const v = argv[++i];
    if (v === undefined || v.startsWith("--")) throw new ErrorDeUso(`a ${a} le falta su valor`);
    if (tipo === "numero") {
      const n = Number(String(v).replace(",", "."));
      if (!Number.isFinite(n)) throw new ErrorDeUso(`${a} necesita un número (llegó «${v}»)`);
      op[clave(a)] = n;
    } else if (tipo === "lista") op[clave(a)] = v.split(",").map((x) => x.trim()).filter(Boolean);
    else op[clave(a)] = v;
  }
  return { op, pos };
}

/**
 * Envuelve el main de un script. `principal(argv)` devuelve el código de salida (o una promesa con él).
 * ErrorDeUso → 2; cualquier otro error → 1. Los mensajes van a stderr, en español.
 */
export async function correr(principal, argv = process.argv.slice(2)) {
  try {
    const c = await principal(argv);
    process.exitCode = typeof c === "number" ? c : 0;
  } catch (e) {
    if (e instanceof ErrorDeUso || e?.name === "ErrorDeUso") {
      process.stderr.write(`Error de uso: ${e.message}\nPrueba con --help.\n`);
      process.exitCode = 2;
    } else {
      process.stderr.write(`No se pudo: ${e?.message ?? e}\n`);
      process.exitCode = 1;
    }
  }
}

/** Imprime el resultado en JSON o con la función de texto del script. */
export function imprimir(resultado, { json = false, texto = (r) => String(r) } = {}) {
  const s = json ? JSON.stringify(resultado, null, 2) : texto(resultado);
  process.stdout.write(s.endsWith("\n") ? s : s + "\n");
}

// ---------- texto ----------

/** Minúsculas, sin acentos (conserva la ñ), sin comillas ni signos, espacios colapsados. */
export function normalizar(texto) {
  return String(texto ?? "")
    .toLowerCase()
    .replace(/ñ/g, "\u0001")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\u0001/g, "ñ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Lista de palabras normalizadas (letras, ñ, dígitos). */
export function palabras(texto) {
  const n = normalizar(texto);
  return n ? n.split(" ") : [];
}

let vaciasCache = null;
function vaciasDe(lexico) {
  if (lexico && Array.isArray(lexico.vacias)) {
    if (!lexico.__vacias) Object.defineProperty(lexico, "__vacias", { value: new Set(lexico.vacias.map(normalizar)), enumerable: false });
    return lexico.__vacias;
  }
  if (!vaciasCache) vaciasCache = new Set((cargarLexico().vacias || []).map(normalizar));
  return vaciasCache;
}

/** Quita las palabras vacías del léxico y las de menos de MIN_LETRAS_CONTENIDO letras. */
export function contenido(lista, lexico) {
  const vacias = vaciasDe(lexico);
  return lista.filter((p) => p.length >= MIN_LETRAS_CONTENIDO && !vacias.has(p));
}

/** Plegado ligero: junta singular y plural («ciones» → «cion», quita «es» o «s» finales). No es un lematizador. */
export function raiz(palabra) {
  const p = String(palabra);
  if (p.endsWith("ciones")) return p.slice(0, -6) + "cion";
  if (p.length > 4 && p.endsWith("es")) return p.slice(0, -2);
  if (p.length > 3 && p.endsWith("s")) return p.slice(0, -1);
  return p;
}

const raicesDe = (texto, lexico) => new Set(contenido(palabras(texto), lexico).map(raiz));

/** |A ∩ B| / min(|A|, |B|) sobre raíces de contenido. 0 si alguna queda vacía. */
export function similitud(a, b, lexico) {
  const A = raicesDe(a, lexico);
  const B = raicesDe(b, lexico);
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const x of A) if (B.has(x)) n++;
  return n / Math.min(A.size, B.size);
}

/** Similitud coseno de dos bolsas (Map o objeto palabra → frecuencia). */
export function coseno(a, b) {
  const A = a instanceof Map ? a : new Map(Object.entries(a || {}));
  const B = b instanceof Map ? b : new Map(Object.entries(b || {}));
  let punto = 0;
  let na = 0;
  let nb = 0;
  for (const [k, v] of A) {
    na += v * v;
    if (B.has(k)) punto += v * B.get(k);
  }
  for (const v of B.values()) nb += v * v;
  return na && nb ? punto / Math.sqrt(na * nb) : 0;
}

/**
 * Lee lexico-es.json (junto a este módulo) y le suma el léxico personal (memoria/lexico.json) si la ruta existe.
 * Del personal se toman: muletillas_extra, no_son_muletilla, vagas_extra (se suman a «vagas»), nombres_propios
 * (no cuentan como gritar en un título) y pesos_gancho (reemplaza los pesos de gancho.mjs si suman 100).
 */
export function cargarLexico(rutaPersonal) {
  const base = JSON.parse(fs.readFileSync(path.join(AQUI, "lexico-es.json"), "utf8"));
  base.muletillas_extra = [];
  base.no_son_muletilla = [];
  base.nombres_propios = [];
  base.pesos_gancho = null;
  if (rutaPersonal && fs.existsSync(rutaPersonal)) {
    let p;
    try {
      p = JSON.parse(fs.readFileSync(rutaPersonal, "utf8"));
    } catch {
      throw new ErrorDeDatos(`el léxico personal no es JSON válido: ${rutaPersonal}`);
    }
    const lista = (x) => (Array.isArray(x) ? x : []);
    base.muletillas_extra = lista(p.muletillas_extra);
    base.no_son_muletilla = lista(p.no_son_muletilla);
    base.nombres_propios = lista(p.nombres_propios).map(String);
    base.vagas = [...base.vagas, ...lista(p.vagas_extra).map(String)];
    base.pesos_gancho = p.pesos_gancho && typeof p.pesos_gancho === "object" ? p.pesos_gancho : null;
  }
  return base;
}

// ---------- tiempos ----------

/** 75 → «1:15»; con { horas } o si pasa de una hora → «1:01:15». */
export function aTiempo(seg, { horas = false } = {}) {
  const s = Math.max(0, Math.floor(Number(seg) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  if (horas || h > 0) return `${h}:${String(m).padStart(2, "0")}:${ss}`;
  return `${Math.floor(s / 60)}:${ss}`;
}

/** «75», «1:15», «0:01:15», «00:01:15,500» → segundos. Inválido → ErrorDeUso. */
export function deTiempo(texto) {
  const t = String(texto ?? "").trim().replace(",", ".");
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
  const m = t.match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/);
  if (!m || Number(m[3]) >= 60 || (m[1] !== undefined && Number(m[2]) >= 60)) throw new ErrorDeUso(`tiempo inválido: «${texto}» (usa segundos, M:SS o H:MM:SS)`);
  return Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

// ---------- transcripciones ----------

const RE_MARCA = /^\s*((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})\s*-->\s*((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})/;
const limpiarCue = (t) => t.replace(/<[^>]+>/g, "").replace(/\{\\[^}]*\}/g, "").replace(/\s+/g, " ").trim();

function bloquesConTiempo(texto) {
  const segmentos = [];
  const bloques = texto.split(/\r?\n[ \t]*\r?\n/);
  for (const b of bloques) {
    const ls = b.split(/\r?\n/);
    const k = ls.findIndex((l) => RE_MARCA.test(l));
    if (k < 0) continue;
    if (/^(NOTE|STYLE|REGION)\b/.test(ls[0].trim())) continue;
    const m = ls[k].match(RE_MARCA);
    const ini = deTiempo(m[1]);
    const fin = deTiempo(m[2]);
    const t = limpiarCue(ls.slice(k + 1).join(" "));
    if (t && fin >= ini) segmentos.push({ ini, fin, texto: t });
  }
  return segmentos;
}

function desdeJson(j) {
  // JSON de Whisper (openai/whisper): segments[].start/end/text y, con --word_timestamps, words[].start/end/word.
  if (j && Array.isArray(j.segments)) {
    return {
      formato: "whisper-json",
      segmentos: j.segments
        .filter((s) => Number.isFinite(Number(s.start)) && Number.isFinite(Number(s.end)))
        .map((s) => {
          const seg = { ini: Number(s.start), fin: Number(s.end), texto: String(s.text ?? "").trim() };
          if (Array.isArray(s.words) && s.words.length) {
            seg.palabras = s.words
              .filter((w) => Number.isFinite(Number(w.start)) && Number.isFinite(Number(w.end)))
              .map((w) => ({ ini: Number(w.start), fin: Number(w.end), texto: String(w.word ?? w.text ?? "").trim() }));
          }
          return seg;
        })
        .filter((s) => s.texto),
    };
  }
  // JSON de whisper.cpp (-oj): transcription[].offsets.from/to en milisegundos.
  if (j && Array.isArray(j.transcription)) {
    return {
      formato: "whispercpp-json",
      segmentos: j.transcription
        .filter((s) => s.offsets && Number.isFinite(Number(s.offsets.from)) && Number.isFinite(Number(s.offsets.to)))
        .map((s) => ({ ini: Number(s.offsets.from) / 1000, fin: Number(s.offsets.to) / 1000, texto: String(s.text ?? "").trim() }))
        .filter((s) => s.texto),
    };
  }
  return { formato: "json", segmentos: [] };
}

/**
 * Lee una transcripción con tiempos: SRT, WebVTT, JSON de Whisper o JSON de whisper.cpp (se detecta por contenido).
 * Devuelve { formato, segmentos: [{ ini, fin, texto, palabras? }], duracion } en segundos.
 */
export function leerTranscripcion(ruta) {
  let texto;
  try {
    texto = fs.readFileSync(ruta, "utf8").replace(/^﻿/, "");
  } catch {
    throw new ErrorDeDatos(`no puedo leer la transcripción: ${ruta}`);
  }
  let r;
  if (/^\s*[{[]/.test(texto)) {
    let j;
    try {
      j = JSON.parse(texto);
    } catch {
      throw new ErrorDeDatos("la transcripción parece JSON pero no se puede leer");
    }
    r = desdeJson(j);
  } else {
    r = { formato: /^\s*WEBVTT/.test(texto) ? "vtt" : "srt", segmentos: bloquesConTiempo(texto) };
  }
  if (!r.segmentos.length) throw new ErrorDeDatos("la transcripción no trae segmentos con tiempos (usa SRT, VTT o el JSON de Whisper)");
  r.segmentos.sort((a, b) => a.ini - b.ini);
  return { ...r, duracion: Math.max(...r.segmentos.map((s) => s.fin)) };
}

/** Une segmentos en oraciones con ini/fin: corta en «. ? ! …» o en una pausa de PAUSA_ORACION o más. */
export function oraciones(segmentos) {
  const out = [];
  let cur = null;
  for (const s of segmentos || []) {
    const t = String(s.texto ?? "").trim();
    if (!t) continue;
    if (cur && s.ini - cur.fin >= PAUSA_ORACION) { out.push(cur); cur = null; }
    if (!cur) cur = { ini: s.ini, fin: s.fin, texto: t };
    else { cur.fin = s.fin; cur.texto += " " + t; }
    if (/[.?!…]["»”')]*$/.test(t)) { out.push(cur); cur = null; }
  }
  if (cur) out.push(cur);
  return out;
}

// ---------- CSV y estadística ----------

function partirLinea(linea, sep) {
  const out = [];
  let celda = "";
  let comillas = false;
  for (let i = 0; i < linea.length; i++) {
    const ch = linea[i];
    if (comillas) {
      if (ch === '"' && linea[i + 1] === '"') { celda += '"'; i++; }
      else if (ch === '"') comillas = false;
      else celda += ch;
    } else if (ch === '"') comillas = true;
    else if (ch === sep) { out.push(celda); celda = ""; }
    else celda += ch;
  }
  out.push(celda);
  return out.map((c) => c.trim());
}

function contarFuera(linea, ch) {
  let n = 0;
  let comillas = false;
  for (const c of linea) {
    if (c === '"') comillas = !comillas;
    else if (c === ch && !comillas) n++;
  }
  return n;
}

/** Filas de un CSV como objetos. Detecta «,» «;» o tabulador, comillas, BOM y números con coma decimal o «%». */
export function leerCsv(texto) {
  const lineas = String(texto ?? "").replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (!lineas.length) return [];
  const cuentas = [",", ";", "\t"].map((s) => [s, contarFuera(lineas[0], s)]).sort((a, b) => b[1] - a[1]);
  const sep = cuentas[0][1] > 0 ? cuentas[0][0] : ",";
  const encabezados = partirLinea(lineas[0], sep);
  const aValor = (v) => {
    const s = v.replace(/\s*%$/, "");
    if (/^-?\d+(?:[.,]\d+)?$/.test(s) && !(sep === "," && s.includes(","))) return Number(s.replace(",", "."));
    return v;
  };
  return lineas.slice(1).map((l) => {
    const c = partirLinea(l, sep);
    const fila = {};
    encabezados.forEach((h, i) => { fila[h] = aValor(c[i] ?? ""); });
    return fila;
  });
}

/** Mediana; 0 si la lista está vacía. */
export function mediana(xs) {
  const a = (xs || []).filter((x) => Number.isFinite(x)).sort((x, y) => x - y);
  if (!a.length) return 0;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

/** Desviación estándar de muestra (n − 1): con pocos datos no subestima la variación. 0 con menos de 2. */
export function desviacion(xs) {
  const a = (xs || []).filter((x) => Number.isFinite(x));
  if (a.length < 2) return 0;
  const m = a.reduce((s, x) => s + x, 0) / a.length;
  return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1));
}

/** Recta por mínimos cuadrados: { pendiente, corte }. */
export function regresion(xs, ys) {
  const n = Math.min(xs.length, ys.length);
  if (!n) return { pendiente: 0, corte: 0 };
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < n; i++) { sx += xs[i]; sy += ys[i]; }
  const mx = sx / n;
  const my = sy / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) { num += (xs[i] - mx) * (ys[i] - my); den += (xs[i] - mx) ** 2; }
  const pendiente = den ? num / den : 0;
  return { pendiente, corte: my - pendiente * mx };
}

// ---------- capítulos ----------

// Reglas de YouTube para que los capítulos aparezcan (ayuda oficial de YouTube): el primero en 0:00, 3 o más, en
// orden creciente y cada uno de 10 segundos o más.
const CAPITULOS_MIN = 3;
const CAPITULO_MIN_S = 10;

/** Valida una lista [{ inicio, tiempo? }] con las reglas de YouTube. Devuelve { ok, errores: [texto] }. */
export function validarCapitulos(lista, { duracion } = {}) {
  const errores = [];
  const l = lista || [];
  const nombre = (c) => c.tiempo || aTiempo(c.inicio);
  if (!l.length || l[0].inicio !== 0) errores.push("el primer capítulo tiene que empezar en 0:00");
  if (l.length < CAPITULOS_MIN) errores.push(`hacen falta ${CAPITULOS_MIN} capítulos o más (hay ${l.length})`);
  for (let i = 1; i < l.length; i++) {
    if (l[i].inicio <= l[i - 1].inicio) errores.push(`${nombre(l[i])} no va después de ${nombre(l[i - 1])}: los tiempos tienen que crecer`);
    else if (l[i].inicio - l[i - 1].inicio < CAPITULO_MIN_S) errores.push(`el capítulo de ${nombre(l[i - 1])} dura menos de ${CAPITULO_MIN_S} s`);
  }
  if (duracion && l.length) {
    const u = l[l.length - 1];
    if (u.inicio >= duracion) errores.push(`${nombre(u)} empieza después del final del video`);
    else if (duracion - u.inicio < CAPITULO_MIN_S) errores.push(`el último capítulo (${nombre(u)}) dura menos de ${CAPITULO_MIN_S} s`);
  }
  return { ok: errores.length === 0, errores };
}

// ---------- llaves y YouTube Data API ----------

/** Valor de la llave desde el entorno o el .env de cwd. Nunca se imprime. null si no está. */
export function leerLlave(nombre, cwd = process.cwd()) {
  const env = process.env[nombre];
  if (env && env.trim()) return env.trim();
  let texto;
  try {
    texto = fs.readFileSync(path.join(cwd, ".env"), "utf8");
  } catch {
    return null;
  }
  for (const linea of texto.split(/\r?\n/)) {
    const m = linea.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m || m[1] !== nombre) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    else v = v.replace(/\s+#.*$/, "");
    return v.trim() || null;
  }
  return null;
}

function traducirError(estado, cuerpo) {
  const razon = cuerpo?.error?.errors?.[0]?.reason || cuerpo?.error?.status || "";
  const texto = `${razon} ${cuerpo?.error?.message || ""}`;
  if (/quota|rateLimit/i.test(texto)) return "cuota agotada de la YouTube Data API: espera a que se renueve (medianoche, hora del Pacífico) o reduce los canales";
  if (/keyInvalid|API_KEY_INVALID|API key not valid|keyExpired/i.test(texto) || estado === 400 && /key/i.test(texto)) return "la llave de YouTube no es válida: revísala en Google Cloud (Credenciales) y en tu .env";
  if (/accessNotConfigured|SERVICE_DISABLED|has not been used/i.test(texto)) return "la YouTube Data API v3 no está habilitada en tu proyecto de Google Cloud";
  if (estado === 403) return "la API de YouTube negó el acceso (403): revisa las restricciones de tu llave";
  if (estado === 404) return "no encontrado en YouTube: revisa el canal o el video";
  return `la API de YouTube respondió ${estado}`;
}

/**
 * Una llamada GET a https://www.googleapis.com/youtube/v3/<ruta>. La llave va en el encabezado X-goog-api-key, nunca
 * en la URL. 15 s de tiempo máximo y un reintento si responde 5xx. `pedir` es la función de red (por defecto fetch).
 * Con ARQ_SIN_RED=1 no llama y lanza ErrorDeDatos.
 */
export async function pedirYouTube(ruta, parametros = {}, { pedir = globalThis.fetch, llave } = {}) {
  if (process.env.ARQ_SIN_RED === "1") throw new ErrorDeDatos("sin red (ARQ_SIN_RED=1): no se llamó a la API");
  if (!llave) throw new ErrorDeDatos("falta la llave YOUTUBE_API_KEY (ponla en .env; cómo sacarla: references/api.md de la skill referentes)");
  const u = new URL(API + String(ruta).replace(/^\/+/, ""));
  for (const [k, v] of Object.entries(parametros)) if (v !== undefined && v !== null) u.searchParams.set(k, String(v));
  let ultimo = null;
  for (let intento = 0; intento <= REINTENTOS; intento++) {
    let r;
    try {
      const init = { method: "GET", headers: { "X-goog-api-key": llave, Accept: "application/json" } };
      if (typeof AbortSignal !== "undefined" && AbortSignal.timeout) init.signal = AbortSignal.timeout(TIEMPO_MAXIMO_MS);
      r = await pedir(u.toString(), init);
    } catch (e) {
      ultimo = new ErrorDeDatos(e?.name === "TimeoutError" ? "la API de YouTube no contestó en 15 s" : `no hay conexión con la API de YouTube (${e?.message ?? e})`);
      continue;
    }
    let cuerpo = null;
    try { cuerpo = await r.json(); } catch { cuerpo = null; }
    if (r.ok) return cuerpo ?? {};
    ultimo = new ErrorDeDatos(traducirError(r.status, cuerpo));
    if (r.status < 500) break;
  }
  throw ultimo;
}

/** «PT1H2M5S» → 3725. Vacío o raro → null. */
export function duracionIso(iso) {
  const m = String(iso ?? "").match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/);
  if (!m) return null;
  return Number(m[1] || 0) * 86400 + Number(m[2] || 0) * 3600 + Number(m[3] || 0) * 60 + Number(m[4] || 0);
}

/**
 * Trae un canal y sus últimos videos con 3 llamadas de 1 unidad de cuota cada una: channels, playlistItems y videos.
 * `canal`: «@nombre» o id «UC…». Devuelve { canal: { id, nombre, handle, suscriptores, videos }, unidades }.
 */
export async function traerCanal(canal, { porCanal = 40, pedir, llave } = {}) {
  const c = String(canal ?? "").trim();
  if (!c) throw new ErrorDeUso("falta el canal (@nombre o id UC…)");
  const porId = /^UC[\w-]{10,}$/.test(c);
  const ch = await pedirYouTube("channels", { part: "snippet,statistics,contentDetails", ...(porId ? { id: c } : { forHandle: c.startsWith("@") ? c : `@${c}` }) }, { pedir, llave });
  const item = ch?.items?.[0];
  if (!item) throw new ErrorDeDatos(`no encontré el canal ${c} en YouTube`);
  const subidas = item.contentDetails?.relatedPlaylists?.uploads;
  if (!subidas) throw new ErrorDeDatos(`el canal ${c} no tiene lista de subidas pública`);
  const n = Math.max(1, Math.min(Math.round(porCanal) || 40, MAX_POR_PAGINA));
  const pl = await pedirYouTube("playlistItems", { part: "contentDetails", playlistId: subidas, maxResults: n }, { pedir, llave });
  const ids = (pl?.items || []).map((x) => x.contentDetails?.videoId).filter(Boolean).slice(0, MAX_POR_PAGINA);
  let videos = [];
  if (ids.length) {
    const vs = await pedirYouTube("videos", { part: "snippet,statistics,contentDetails", id: ids.join(",") }, { pedir, llave });
    videos = (vs?.items || []).map((v) => ({
      id: v.id,
      titulo: v.snippet?.title ?? "",
      publicado: v.snippet?.publishedAt ?? null,
      duracion_s: duracionIso(v.contentDetails?.duration),
      vistas: v.statistics?.viewCount !== undefined ? Number(v.statistics.viewCount) : null,
      me_gusta: v.statistics?.likeCount !== undefined ? Number(v.statistics.likeCount) : null,
      comentarios: v.statistics?.commentCount !== undefined ? Number(v.statistics.commentCount) : null,
    }));
  }
  const st = item.statistics || {};
  return {
    unidades: ids.length ? 3 : 2,
    canal: {
      id: item.id,
      nombre: item.snippet?.title ?? "",
      handle: porId ? item.snippet?.customUrl ?? null : c.startsWith("@") ? c : `@${c}`,
      suscriptores: st.hiddenSubscriberCount || st.subscriberCount === undefined ? null : Number(st.subscriberCount),
      videos,
    },
  };
}

/** Fecha AAAA-MM-DD local. */
export function hoy() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
