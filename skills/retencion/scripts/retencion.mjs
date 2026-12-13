#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// retencion.mjs: lee el CSV de retención de la audiencia exportado de YouTube Studio y saca cinco lecturas: cuánto
// dura el gancho y cuánta gente queda, las caídas más fuertes, los regresos, el desgaste del medio y la salida.
// Termina en una sola palanca. No asume nombres exactos de columna. Sin red, sin dependencias.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { leerCsv, leerTranscripcion, mediana, regresion, deTiempo } from "./comun.mjs";

// Por qué 20 puntos: uno cada 5 % del video; con menos no se puede ubicar un momento.
export const MIN_PUNTOS = 20;
// Rodilla del gancho: la caída por paso baja de 2 veces la mediana y se mantiene así 3 pasos. Por qué 2 veces: separa
// la caída del arranque (siempre mayor) del goteo normal. Por qué 3 pasos: uno o dos pasos tranquilos pueden ser
// ruido dentro del arranque.
export const FACTOR_RODILLA = 2;
export const PASOS_RODILLA = 3;
// Piso del umbral de rodilla en puntos: en exports muy planos la mediana puede ser casi 0 y ningún paso la cumpliría.
export const PISO_RODILLA = 0.25;
// Veredicto del gancho sin «tu normal» (valores de partida nuestros, no de YouTube): firme ≥ 70, flojo de 55 a 69,
// roto < 55. Se sustituyen por tu mediana (--base) en cuanto tienes 6 videos.
export const GANCHO_FIRME = 70;
export const GANCHO_FLOJO = 55;
// Con --base: firme si quedas dentro de 5 puntos o arriba, flojo hasta 15 abajo, roto más abajo. Por qué 5: de un video
// a otro la retención del gancho se mueve unos pocos puntos sin que nada cambie; 15 ya es otra liga.
export const BASE_FIRME = 5;
export const BASE_FLOJO = 15;
// Caídas: tramos de hasta 3 pasos que pierden más de max(1.5 puntos, 3 × mediana) y en los que al menos un paso cae
// más que la rodilla (2 × mediana). Por qué relativo: no depende de cuántos
// puntos trae el export. Por qué 1.5 de piso: evita llamar caída al ruido en videos muy planos.
export const PASOS_CAIDA = 3;
export const FACTOR_CAIDA = 3;
export const PISO_CAIDA = 1.5;
export const TOP_CAIDAS = 3;
// Regreso: la curva sube 1 punto o más frente al paso anterior. Por qué 1: subidas menores son redondeo del export.
export const MIN_REGRESO = 1;
export const TOP_REGRESOS = 3;
// Desgaste en puntos perdidos por cada 10 % del video (para comparar videos de distinta duración): plano < 3,
// normal de 3 a 6, empinado > 6. Se mide hasta el 90 % para no mezclarlo con la salida.
export const DESGASTE_PLANO = 3;
export const DESGASTE_EMPINADO = 6;
export const DESGASTE_HASTA = 90;
// Salida: último 8 % del video. Por qué 8 %: cubre la despedida típica sin comerse el remate. Se nota si pierde más
// del doble de lo que el desgaste predice para ese tramo.
export const SALIDA_DESDE = 92;
export const FACTOR_SALIDA = 2;
// Por qué ±6 s: la gente se va unos segundos después de lo que la aburrió.
export const CONTEXTO_S = 6;

const AYUDA = `retencion.mjs: lee el CSV de retención de la audiencia de YouTube Studio y dice dónde se va la gente.

Uso:
  node retencion.mjs <csv> [--duracion <mm:ss|s>] [--transcripcion <archivo>] [--base <pct>] [--json]

  <csv>            el export de Studio (columna de posición y de retención absoluta; con , o ; y coma decimal).
  --duracion       duración del video. Sin ella y con el eje en porcentaje, todo sale en porcentaje del video.
  --transcripcion  SRT, VTT o JSON de Whisper del video final: cada caída trae lo que decías ahí (±6 s).
  --base           tu normal: la retención del gancho de tus videos, en porcentaje.
  --json           salida en JSON.

Cinco lecturas: gancho (rodilla, queda, a los 30 s), caídas (las 3 mayores), regresos, desgaste (puntos por cada 10 %
del video) y salida (último 8 %). Al final, una sola palanca. Compara contra --base si la das; si no, contra valores
de partida (firme ≥ 70, flojo 55 a 69, roto < 55).

Salida: 0 bien · 1 CSV ilegible o con menos de ${MIN_PUNTOS} puntos · 2 error de uso.`;

class ErrorUso extends Error {}
class ErrorDatos extends Error {}

const ESQUEMA = { "--duracion": "texto", "--transcripcion": "texto", "--base": "numero", "--json": "bandera" };

export function leerArgumentos(argv) {
  const op = {};
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--help" || a === "-h") { op.ayuda = true; continue; }
    if (!a.startsWith("--")) { pos.push(a); continue; }
    const tipo = ESQUEMA[a];
    if (!tipo) throw new ErrorUso(`opción desconocida: ${a}`);
    const clave = a.slice(2);
    if (tipo === "bandera") { op[clave] = true; continue; }
    const v = argv[++i];
    if (v === undefined || v.startsWith("--")) throw new ErrorUso(`a ${a} le falta su valor`);
    if (tipo === "numero") {
      const n = Number(String(v).replace(",", ".").replace("%", ""));
      if (!Number.isFinite(n) || n <= 0 || n > 100) throw new ErrorUso(`${a} necesita un porcentaje entre 0 y 100 (llegó «${v}»)`);
      op[clave] = n;
    } else op[clave] = v;
  }
  if (op.ayuda) return { op, pos };
  if (pos.length !== 1) throw new ErrorUso("falta la ruta del CSV (un solo archivo)");
  if (op.duracion !== undefined) op.duracion = deTiempo(op.duracion);
  return { op, pos };
}

const r2 = (x) => Math.round(x * 100) / 100;

/** Convierte un valor de celda en número: acepta número, «45,2», «45.2 %», «1:15». */
export function aNumero(v) {
  if (typeof v === "number") return v;
  if (v === null || v === undefined) return NaN;
  const s = String(v).trim().replace("%", "").trim();
  if (/^\d+(?::\d{1,2}){1,2}(?:[.,]\d+)?$/.test(s)) return { tiempo: deTiempo(s) };
  return Number(s.replace(/\s/g, "").replace(",", "."));
}

/** Encuentra las columnas de posición y retención absoluta, o usa las dos primeras columnas numéricas. */
export function columnas(filas) {
  const claves = Object.keys(filas[0] || {});
  const norm = (k) => k.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  let posicion = claves.find((k) => /posici|position|tiempo|time|segundo|second/.test(norm(k)));
  let retencion = claves.find((k) => k !== posicion && /absolut|retenci|retention|viendo|watching/.test(norm(k)) && !/relativ/.test(norm(k)));
  if (!posicion || !retencion) {
    const numericas = claves.filter((k) => !/relativ/.test(norm(k)) && filas.every((f) => { const n = aNumero(f[k]); return typeof n === "object" || Number.isFinite(n); }));
    posicion = posicion || numericas[0];
    retencion = retencion || numericas.find((k) => k !== posicion);
  }
  return { posicion, retencion };
}

/** Lee el texto del CSV y devuelve la curva normalizada. */
export function leerCurva(texto, { duracion } = {}) {
  const filas = leerCsv(texto);
  if (!filas.length) throw new ErrorDatos("el CSV está vacío o no se puede leer");
  const { posicion, retencion } = columnas(filas);
  if (!posicion || !retencion) throw new ErrorDatos("no encuentro una columna de posición y otra de retención");
  let puntos = filas.map((f) => ({ p: aNumero(f[posicion]), v: aNumero(f[retencion]) }))
    .filter((x) => (typeof x.p === "object" || Number.isFinite(x.p)) && Number.isFinite(x.v));
  if (puntos.length < MIN_PUNTOS) throw new ErrorDatos(`el CSV trae ${puntos.length} puntos; con tan pocos puntos no se puede ubicar un momento (mínimo ${MIN_PUNTOS})`);
  const ejeTiempo = typeof puntos[0].p === "object";
  let p = puntos.map((x) => (ejeTiempo ? x.p.tiempo : x.p));
  let v = puntos.map((x) => x.v);
  // Retención de 0 a 1 → de 0 a 100.
  if (Math.max(...v) <= 1.5) v = v.map((x) => x * 100);
  let eje;
  let dur = duracion || null;
  if (ejeTiempo) {
    eje = "s";
    dur = dur || p[p.length - 1];
  } else {
    if (Math.max(...p) <= 1.5) p = p.map((x) => x * 100);
    eje = "%";
  }
  // Todo se trabaja en porcentaje del video (x) para comparar videos de distinta duración.
  const x = ejeTiempo ? p.map((s) => (s / dur) * 100) : p;
  const orden = x.map((_, i) => i).sort((a, b) => x[a] - x[b]);
  return { x: orden.map((i) => x[i]), v: orden.map((i) => v[i]), duracion: dur, eje, columnas: { posicion, retencion } };
}

/** Texto de la transcripción entre dos segundos. */
function seDecia(transcripcion, desde, hasta) {
  if (!transcripcion) return undefined;
  return transcripcion.segmentos.filter((s) => s.fin > desde && s.ini < hasta).map((s) => s.texto.trim()).join(" ");
}

/** Corre las cinco lecturas sobre una curva. */
export function diagnosticar(curva, opciones = {}) {
  const { x, v } = curva;
  const dur = curva.duracion || null;
  const enUnidad = (pct) => (dur ? r2((pct / 100) * dur) : r2(pct));
  const unidad = dur ? "s" : "%";
  const falta = dur ? [] : ["duracion"];
  const n = v.length;
  const caida = v.map((y, k) => (k === 0 ? 0 : v[k - 1] - y));
  const med = mediana(caida.slice(1).map((d) => Math.max(0, d)));

  // 1. Gancho: la rodilla.
  const umbralRodilla = Math.max(FACTOR_RODILLA * med, PISO_RODILLA);
  let rodilla = n - 1;
  for (let k = 1; k + PASOS_RODILLA - 1 < n; k++) {
    let quieto = true;
    for (let j = 0; j < PASOS_RODILLA; j++) if (caida[k + j] >= umbralRodilla) quieto = false;
    if (quieto) { rodilla = k; break; }
  }
  const queda = r2(v[rodilla]);
  let veredicto;
  let contra;
  if (opciones.base) {
    contra = { tipo: "tu normal", valor: opciones.base };
    const dif = opciones.base - queda;
    veredicto = dif <= BASE_FIRME ? "firme" : dif <= BASE_FLOJO ? "flojo" : "roto";
  } else {
    contra = { tipo: "valores de partida", firme: GANCHO_FIRME, flojo: GANCHO_FLOJO };
    veredicto = queda >= GANCHO_FIRME ? "firme" : queda >= GANCHO_FLOJO ? "flojo" : "roto";
  }
  let a30 = null;
  if (dur) {
    const px = (30 / dur) * 100;
    const k = x.findIndex((xx) => xx >= px);
    if (k === 0) a30 = r2(v[0]);
    else if (k > 0) a30 = r2(v[k - 1] + ((v[k] - v[k - 1]) * (px - x[k - 1])) / (x[k] - x[k - 1]));
  }
  const gancho = { asienta_en: enUnidad(x[rodilla]), unidad, queda, a_los_30s: a30, veredicto, contra };

  // Salida: desde el último punto antes del 92 %.
  let ks = x.findIndex((xx) => xx >= SALIDA_DESDE);
  if (ks < 0) ks = n - 1;
  const inicioSalida = Math.max(rodilla, ks - 1);

  // 3. Regresos.
  const subidas = [];
  for (let k = 1; k < n; k++) if (v[k] - v[k - 1] >= MIN_REGRESO) subidas.push(k);
  const regresos = subidas.map((k) => ({ en: enUnidad(x[k]), unidad, sube: r2(v[k] - v[k - 1]), k }))
    .sort((a, b) => b.sube - a.sube).slice(0, TOP_REGRESOS)
    .map(({ k, ...r }) => (opciones.transcripcion && dur ? { ...r, se_decia: seDecia(opciones.transcripcion, r.en - CONTEXTO_S, r.en + CONTEXTO_S) } : r));

  // 2. Caídas: entre la rodilla y el inicio de la salida, tramos de hasta 3 pasos.
  const umbralCaida = Math.max(PISO_CAIDA, FACTOR_CAIDA * med);
  const ventanas = [];
  for (let i = rodilla; i < inicioSalida; i++) {
    let mejor = null;
    for (let L = 1; L <= PASOS_CAIDA && i + L <= inicioSalida; L++) {
      const pierde = v[i] - v[i + L];
      if (!mejor || pierde > mejor.pierde + 1e-9) mejor = { i, f: i + L, pierde };
    }
    // Además del total, al menos un paso del tramo tiene que caer más rápido que el goteo (más de FACTOR_RODILLA ×
    // mediana): en una curva de goteo parejo con pasos gruesos, tres pasos normales suman lo mismo que el umbral y no
    // son una caída.
    const pasoFuerte = mejor && caida.slice(mejor.i + 1, mejor.f + 1).some((c) => c > umbralRodilla);
    if (mejor && mejor.pierde > umbralCaida && pasoFuerte) ventanas.push(mejor);
  }
  ventanas.sort((a, b) => b.pierde - a.pierde);
  const elegidas = [];
  for (const w of ventanas) {
    if (elegidas.length >= TOP_CAIDAS) break;
    if (elegidas.some((e) => w.i < e.f && e.i < w.f)) continue;
    elegidas.push(w);
  }
  // Se recorta cada tramo a los pasos que de verdad caen fuerte, para no empezar la caída en un paso de goteo.
  for (const w of elegidas) {
    while (w.f - w.i > 1 && caida[w.i + 1] < umbralRodilla) w.i++;
    while (w.f - w.i > 1 && caida[w.f] < umbralRodilla) w.f--;
    w.pierde = v[w.i] - v[w.f];
  }
  elegidas.sort((a, b) => b.pierde - a.pierde);
  const caidas = elegidas.map((w) => {
    const c = { inicio: enUnidad(x[w.i]), fin: enUnidad(x[w.f]), unidad, pierde: r2(w.pierde) };
    if (opciones.transcripcion && dur) c.se_decia = seDecia(opciones.transcripcion, c.inicio - CONTEXTO_S, c.fin + CONTEXTO_S);
    return c;
  });

  // 4. Desgaste: pendiente entre la rodilla y el 90 %, con los regresos aplanados (cuentan como paso sin cambio).
  const esSubida = new Set(subidas);
  const ajustada = [v[0]];
  for (let k = 1; k < n; k++) ajustada.push(ajustada[k - 1] - (esSubida.has(k) ? 0 : caida[k]));
  const idx = [];
  for (let k = rodilla; k < n && x[k] <= DESGASTE_HASTA; k++) idx.push(k);
  let porDecima = 0;
  if (idx.length >= 2) {
    const { pendiente } = regresion(idx.map((k) => x[k]), idx.map((k) => ajustada[k]));
    porDecima = r2(-pendiente * 10);
  }
  const desgaste = { puntos_por_10pct: porDecima, veredicto: porDecima < DESGASTE_PLANO ? "plano" : porDecima <= DESGASTE_EMPINADO ? "normal" : "empinado" };

  // 5. Salida.
  const pierdeSalida = r2(v[inicioSalida] - v[n - 1]);
  const tramo = x[n - 1] - x[inicioSalida];
  const predicho = r2((Math.max(porDecima, 0) * tramo) / 10);
  const salida = { desde: enUnidad(x[inicioSalida]), unidad, pierde: pierdeSalida, predicho, se_nota: pierdeSalida > FACTOR_SALIDA * predicho && pierdeSalida > 0 };

  // Palanca: gancho roto → la caída mayor → salida que se nota → desgaste empinado → gancho.
  let palanca;
  if (gancho.veredicto === "roto") palanca = { lectura: "gancho", por_que: `el gancho deja a ${queda} % cuando se asienta; es lo que más gente ve` };
  else if (caidas.length) palanca = { lectura: "caidas", donde: caidas[0].inicio, unidad, por_que: `la caída mayor pierde ${caidas[0].pierde} puntos de golpe entre ${caidas[0].inicio} y ${caidas[0].fin} ${unidad}` };
  else if (salida.se_nota) palanca = { lectura: "salida", por_que: `al final se pierden ${pierdeSalida} puntos, más del doble de lo esperado (${predicho})` };
  else if (desgaste.veredicto === "empinado") palanca = { lectura: "desgaste", por_que: `el medio pierde ${porDecima} puntos por cada 10 % del video` };
  else palanca = { lectura: "gancho", por_que: "nada destaca; el gancho es lo que más gente ve y siempre se puede afinar" };

  return { puntos: n, duracion: dur, eje: curva.eje, columnas: curva.columnas, mediana_caida: r2(med), falta, gancho, caidas, regresos, desgaste, salida, palanca };
}

function aTexto(r) {
  const u = r.gancho.unidad;
  const l = [
    `Puntos: ${r.puntos} · ${r.duracion ? `duración ${r.duracion} s` : "sin duración: todo en % del video"}`,
    `Gancho: se asienta en ${r.gancho.asienta_en} ${u} y queda ${r.gancho.queda} % → ${r.gancho.veredicto} (contra ${r.gancho.contra.tipo})${r.gancho.a_los_30s !== null ? ` · a los 30 s: ${r.gancho.a_los_30s} %` : ""}`,
  ];
  if (r.caidas.length) for (const c of r.caidas) l.push(`Caída: de ${c.inicio} a ${c.fin} ${u}, pierde ${c.pierde} puntos${c.se_decia ? ` · decías: «${c.se_decia.slice(0, 120)}»` : ""}`);
  else l.push("Caídas: ninguna destaca sobre el goteo normal.");
  for (const g of r.regresos) l.push(`Regreso: en ${g.en} ${u} sube ${g.sube} puntos (buena señal)`);
  l.push(`Desgaste: ${r.desgaste.puntos_por_10pct} puntos por cada 10 % del video → ${r.desgaste.veredicto}`);
  l.push(`Salida: desde ${r.salida.desde} ${u} pierde ${r.salida.pierde} puntos (se esperaban ${r.salida.predicho}) → ${r.salida.se_nota ? "se nota" : "normal"}`);
  l.push(`Palanca: ${r.palanca.lectura}. ${r.palanca.por_que}.`);
  if (r.falta.length) l.push(`Falta: ${r.falta.join(", ")}`);
  return l.join("\n") + "\n";
}

export function principal(argv) {
  const { op, pos } = leerArgumentos(argv);
  if (op.ayuda) { process.stdout.write(AYUDA + "\n"); return 0; }
  if (!fs.existsSync(pos[0])) throw new ErrorDatos(`no encuentro el CSV: ${pos[0]}`);
  let transcripcion = null;
  if (op.transcripcion) {
    if (!fs.existsSync(op.transcripcion)) throw new ErrorDatos(`no encuentro la transcripción: ${op.transcripcion}`);
    transcripcion = leerTranscripcion(op.transcripcion);
  }
  let duracion = op.duracion;
  if (!duracion && transcripcion) duracion = transcripcion.duracion || transcripcion.segmentos.at(-1)?.fin;
  const curva = leerCurva(fs.readFileSync(pos[0], "utf8"), { duracion });
  const r = diagnosticar(curva, { base: op.base, transcripcion });
  process.stdout.write(op.json ? JSON.stringify(r, null, 2) + "\n" : aTexto(r));
  return 0;
}

const esUso = (e) => e instanceof ErrorUso || e?.name === "ErrorDeUso" || e?.constructor?.name === "ErrorDeUso";

if (process.argv[1] && fs.realpathSync(path.resolve(process.argv[1])) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  try {
    process.exitCode = principal(process.argv.slice(2));
  } catch (e) {
    if (esUso(e)) { process.stderr.write(`Error de uso: ${e.message}\nPrueba con --help.\n`); process.exitCode = 2; }
    else { process.stderr.write(`No se pudo leer la retención: ${e.message}\n`); process.exitCode = 1; }
  }
}
