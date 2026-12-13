#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// tramos.mjs: busca en la transcripción con tiempos de un video largo los tramos que funcionan solos como Short.
// Puntúa cada ventana (de inicio de oración a fin de oración) con 5 criterios y elige los mejores sin encimarse.
// Solo librería estándar de Node >= 20 más las copias locales de comun.mjs y gancho.mjs.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { leerTranscripcion, oraciones, cargarLexico, normalizar, palabras, similitud, aTiempo, ErrorDeUso, ErrorDeDatos } from "./comun.mjs";
import * as moduloGancho from "./gancho.mjs";

const AYUDA = `tramos.mjs: encuentra tramos de un video largo que funcionan solos como Short.

Uso:
  node tramos.mjs <transcripción> [--min 18] [--max 45] [--top 4] [--ppm 165] [--lexico <json>] [--json]

La transcripción puede ser SRT, WebVTT o JSON de Whisper (con tiempos). No descarga nada.
Cada tramo empieza donde empieza una oración y termina donde termina otra. Cinco criterios (peso):
  abre_sola (25)  la primera oración no empieza con «y», «pero», «entonces», «eso»…
  gancho (25)     puntaje de gancho.mjs de la primera oración
  giro (20)       un «pero», «resulta que»… entre el 25 % y el 85 % del tramo
  cierra (20)     termina en signo de cierre, la última oración tiene 14 palabras o menos y le sigue una pausa
  densidad (10)   poco silencio y buen ritmo comparado con el resto del video
Se eligen de mayor a menor, sin encimarse más de 30 %, hasta --top. Bajo 50 puntos no se entregan.

Opciones:
  --min, --max  Duración en segundos (por defecto 18 y 45; YouTube admite hasta 180).
  --top         Cuántos tramos como máximo (por defecto 4).
  --ppm         Tu ritmo de habla en palabras por minuto (por defecto 165).
  --lexico      Tu léxico personal (memoria/lexico.json).
  --json        Imprime el resultado como JSON.
  --help        Muestra esta ayuda.

Salida: 0 hay al menos un tramo · 1 ninguno llega a 50 o la transcripción no se puede leer · 2 error de uso.
`;

// Pesos de los criterios (suman 100). abre_sola y gancho valen más porque sin ellos el Short no se entiende o no
// retiene en el primer segundo; giro y cierra le dan forma; densidad es lo que más fácil se arregla en edición.
export const PESOS = { abre_sola: 25, gancho: 25, giro: 20, cierra: 20, densidad: 10 };
// 18 s: lo mínimo para idea, giro y cierre a ritmo normal (unas 50 palabras).
export const MIN_S = 18;
// 45 s: deja margen bajo el minuto, el largo al que más gente está acostumbrada en vertical.
export const MAX_S = 45;
// YouTube admite Shorts de hasta 3 minutos; más que eso ya no es Short.
export const MAX_PERMITIDO = 180;
// 4 tramos: más que eso, de un solo video, casi siempre es relleno.
export const TOP = 4;
// 165 palabras por minuto: punto medio del habla conversacional en español; se cambia por el ritmo medido.
export const PPM = 165;
// El giro sorprende en la parte media: antes del 25 % no hay nada que voltear; después del 85 % no da tiempo.
export const ZONA_GIRO = [0.25, 0.85];
// 14 palabras: el cierre tiene que ser una frase, no un párrafo.
export const MAX_PALABRAS_CIERRE = 14;
// 0.4 s de pausa después del cierre: suficiente para cortar limpio sin que se coma la siguiente palabra.
export const PAUSA_CIERRE = 0.4;
// Densidad completa con 15 % de silencio o menos; baja en línea hasta 0 con 40 %: ahí ya es pensar en voz alta.
export const SILENCIO_BIEN = 0.15;
export const SILENCIO_MAL = 0.4;
// El ritmo del tramo debe ser al menos el 90 % del ritmo medio del video: un poco más lento se tolera.
export const RITMO_RELATIVO = 0.9;
// Dos tramos que comparten más del 30 % de su tiempo son el mismo momento contado dos veces.
export const MAX_ENCIME = 0.3;
// Piso de 50: con menos, el tramo falla en al menos dos de los criterios grandes; mejor no rellenar.
export const PISO = 50;
// 0.3 de parecido entre la última y la primera oración ya permite unir el final con el principio.
export const UMBRAL_BUCLE = 0.3;

// gancho.mjs es la copia local del canon; se busca su función de puntaje por nombre para no atarse a uno solo.
const fnGancho = ["evaluarGancho", "puntuarGancho", "evaluar", "puntuar", "analizarGancho", "analizar"]
  .map((n) => moduloGancho[n])
  .find((f) => typeof f === "function");

export function puntuarGancho(texto, { ppm = PPM, lexico } = {}) {
  if (!fnGancho) return { total: 0, veredicto: "sin-medir" };
  const r = fnGancho(texto, { ppm, lexico });
  const uno = Array.isArray(r) ? r[0] : r?.resultados ? r.resultados[0] : r;
  return { total: Number(uno?.total ?? uno?.puntaje ?? 0), veredicto: uno?.veredicto ?? "" };
}

const redondear = (x, d = 2) => Math.round(x * 10 ** d) / 10 ** d;
const cuantas = (t) => palabras(t).length;

function empiezaCon(texto, lista) {
  const n = normalizar(texto);
  return (lista || []).find((a) => {
    const x = normalizar(a);
    return x && (n === x || n.startsWith(x + " "));
  });
}

function contiene(texto, lista) {
  const n = ` ${normalizar(texto)} `;
  return (lista || []).some((a) => {
    const x = normalizar(a);
    return x && n.includes(` ${x} `);
  });
}

export function buscar(segmentos, { min = MIN_S, max = MAX_S, top = TOP, ppm = PPM, lexico } = {}) {
  const lex = lexico ?? cargarLexico();
  const ors = oraciones(segmentos);
  if (!ors.length) throw new ErrorDeDatos("la transcripción no tiene oraciones con tiempos");
  const inicioVideo = ors[0].ini;
  const finVideo = ors[ors.length - 1].fin;
  const habla = ors.reduce((s, o) => s + Math.max(0, o.fin - o.ini), 0);
  const ritmoMedio = habla > 0 ? ors.reduce((s, o) => s + cuantas(o.texto), 0) / habla : 0;
  const cacheGancho = new Map();

  const candidatos = [];
  for (let i = 0; i < ors.length; i++) {
    for (let j = i; j < ors.length; j++) {
      const ini = ors[i].ini;
      const fin = ors[j].fin;
      const dur = fin - ini;
      if (dur > max) break;
      if (dur < min) continue;
      const tramo = ors.slice(i, j + 1);

      const abre = empiezaCon(tramo[0].texto, lex.anaforas) ? 0 : 1;

      if (!cacheGancho.has(i)) cacheGancho.set(i, puntuarGancho(tramo[0].texto, { ppm, lexico: lex }));
      const g = cacheGancho.get(i);
      const gancho = Math.max(0, Math.min(1, g.total / 100));

      let giro = 0;
      for (let k = 1; k < tramo.length; k++) {
        if (!contiene(tramo[k].texto, lex.giros)) continue;
        const pos = (tramo[k].ini - ini) / dur;
        if (pos >= ZONA_GIRO[0] && pos <= ZONA_GIRO[1]) {
          giro = 1;
          break;
        }
        giro = 0.5;
      }

      const ultima = tramo[tramo.length - 1];
      const siguiente = ors[j + 1];
      const pausa = siguiente ? siguiente.ini - ultima.fin : Infinity;
      const condiciones = [/[.?!…]["»”)]?\s*$/.test(ultima.texto.trim()), cuantas(ultima.texto) <= MAX_PALABRAS_CIERRE, pausa >= PAUSA_CIERRE - 1e-9].filter(Boolean).length;
      const cierra = condiciones === 3 ? 1 : condiciones === 2 ? 0.5 : 0;

      const hablado = tramo.reduce((s, o) => s + Math.max(0, o.fin - o.ini), 0);
      const silencio = Math.max(0, dur - hablado) / dur;
      let densidad = silencio <= SILENCIO_BIEN ? 1 : silencio >= SILENCIO_MAL ? 0 : 1 - (silencio - SILENCIO_BIEN) / (SILENCIO_MAL - SILENCIO_BIEN);
      const ritmo = hablado > 0 ? tramo.reduce((s, o) => s + cuantas(o.texto), 0) / hablado : 0;
      if (ritmoMedio > 0 && ritmo < RITMO_RELATIVO * ritmoMedio) densidad *= ritmo / (RITMO_RELATIVO * ritmoMedio);

      const criterios = { abre_sola: abre, gancho: redondear(gancho), giro, cierra, densidad: redondear(densidad) };
      const puntaje = Math.round(Object.entries(PESOS).reduce((s, [k, p]) => s + p * criterios[k], 0));
      const parecido = tramo.length > 1 ? similitud(ultima.texto, tramo[0].texto, lex) : 0;
      candidatos.push({
        inicio: redondear(ini),
        fin: redondear(fin),
        desde: aTiempo(ini),
        hasta: aTiempo(fin),
        duracion: redondear(dur, 1),
        puntaje,
        criterios,
        gancho_veredicto: g.veredicto,
        silencio: redondear(silencio),
        bucle: { similitud: redondear(parecido), empalma: parecido >= UMBRAL_BUCLE },
        texto: tramo.map((o) => o.texto.trim()).join(" "),
      });
    }
  }

  candidatos.sort((a, b) => b.puntaje - a.puntaje || a.inicio - b.inicio);
  const elegidos = [];
  for (const c of candidatos) {
    if (elegidos.length >= top) break;
    if (c.puntaje < PISO) break;
    const encima = elegidos.some((e) => {
      const comun = Math.min(e.fin, c.fin) - Math.max(e.inicio, c.inicio);
      return comun > 0 && comun / Math.min(e.duracion, c.duracion) > MAX_ENCIME;
    });
    if (!encima) elegidos.push(c);
  }
  return {
    video: { inicio: redondear(inicioVideo), fin: redondear(finVideo), oraciones: ors.length },
    parametros: { min, max, top, ppm, piso: PISO },
    candidatos: candidatos.length,
    mejor_puntaje: candidatos[0]?.puntaje ?? 0,
    tramos: elegidos,
  };
}

export function texto(r) {
  if (!r.tramos.length) return `Ningún tramo llegó a ${r.parametros.piso} puntos (el mejor sacó ${r.mejor_puntaje}). Este video no da shorts con estos criterios.\n`;
  const l = [`${r.tramos.length} tramo(s) de ${r.candidatos} candidatos:`];
  r.tramos.forEach((t, i) => {
    l.push(`${i + 1}. ${t.desde}–${t.hasta} (${t.duracion} s) · ${t.puntaje} puntos${t.bucle.empalma ? " · empalma" : ""}`);
    l.push(`   ${t.texto}`);
  });
  return l.join("\n") + "\n";
}

export function leerArgs(argv) {
  const op = { pos: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const num = () => {
      const v = argv[++i];
      if (v === undefined || v.startsWith("--")) throw new ErrorDeUso(`a ${a} le falta su valor`);
      const n = Number(v);
      if (!Number.isFinite(n) || n <= 0) throw new ErrorDeUso(`${a} necesita un número mayor que 0`);
      return n;
    };
    if (a === "--help" || a === "-h") op.ayuda = true;
    else if (a === "--json") op.json = true;
    else if (a === "--min") op.min = num();
    else if (a === "--max") op.max = num();
    else if (a === "--top") op.top = Math.floor(num());
    else if (a === "--ppm") op.ppm = num();
    else if (a === "--lexico") {
      op.lexico = argv[++i];
      if (!op.lexico) throw new ErrorDeUso("a --lexico le falta la ruta");
    } else if (a.startsWith("-")) throw new ErrorDeUso(`opción desconocida: ${a}`);
    else op.pos.push(a);
  }
  if (op.ayuda) return op;
  if (op.pos.length !== 1) throw new ErrorDeUso("falta la ruta de la transcripción (un solo archivo)");
  const min = op.min ?? MIN_S;
  const max = op.max ?? MAX_S;
  if (max > MAX_PERMITIDO) throw new ErrorDeUso(`--max no puede pasar de ${MAX_PERMITIDO} s (el largo máximo de un Short)`);
  if (min >= max) throw new ErrorDeUso("--min tiene que ser menor que --max");
  return op;
}

export function principal(argv = process.argv.slice(2)) {
  try {
    const op = leerArgs(argv);
    if (op.ayuda) {
      process.stdout.write(AYUDA);
      return 0;
    }
    const lexico = cargarLexico(op.lexico);
    const { segmentos } = leerTranscripcion(path.resolve(op.pos[0]));
    const r = buscar(segmentos, { min: op.min ?? MIN_S, max: op.max ?? MAX_S, top: op.top ?? TOP, ppm: op.ppm ?? PPM, lexico });
    process.stdout.write(op.json ? JSON.stringify(r, null, 2) + "\n" : texto(r));
    return r.tramos.length ? 0 : 1;
  } catch (e) {
    if (e instanceof ErrorDeUso) {
      process.stderr.write(`Error de uso: ${e.message}\nMira: node tramos.mjs --help\n`);
      return 2;
    }
    if (e instanceof ErrorDeDatos || e?.code === "ENOENT") {
      process.stderr.write(`No pasa: ${e.code === "ENOENT" ? "no encontré la transcripción" : e.message}\n`);
      return 1;
    }
    throw e;
  }
}

if (process.argv[1] && fs.realpathSync(path.resolve(process.argv[1])) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = principal();
}
