#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// patrones.mjs — lee el libro de videos (memoria/videos.csv) y calcula, para una métrica, qué rasgos de los videos
// se separan de lo normal. No adivina: solo compara medianas de los videos que sí tienen el dato. Sin red, sin
// dependencias.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Métricas que se pueden comparar: son columnas de memoria/videos.csv.
export const METRICAS = ["retencion_30s_pct", "retencion_gancho_pct", "ctr_pct", "apv_pct", "vistas_7d"];
// Rasgos por defecto. «cubo_duracion» y «dia» no son columnas: se calculan de duracion_s y fecha_publicacion.
export const RASGOS = ["gancho_tipo", "titulo_forma", "formato", "cubo_duracion", "dia"];
// Por qué 3: con uno o dos videos cualquier diferencia puede ser suerte de un día; tres es lo mínimo para ver algo
// que se repite (es la regla 4 de la skill evolucionar).
export const MINIMO_VIDEOS = 3;
// Por qué 2: un grupo de un solo video no es un patrón, es una anécdota.
export const MINIMO_GRUPO = 2;
// Por qué 20 %: en canales chicos los números suben y bajan menos que eso de una semana a otra sin que nada cambie
// (regla 5 de la skill evolucionar).
export const UMBRAL = 0.2;
// Bandas de confianza según cuántos videos tienen el dato (regla 4): 3 a 5 baja, 6 a 11 media, 12 o más alta. Por qué:
// 6 es un mes y medio de un video por semana; 12, un trimestre.
export const BANDAS = [
  { desde: 12, nivel: "alta" },
  { desde: 6, nivel: "media" },
  { desde: 3, nivel: "baja" },
];
// Cubos de duración en minutos. Por qué esos cortes: separan el video corto (< 5), el estándar hablado (5 a 10), el
// largo con capítulos (10 a 20) y el muy largo (> 20), que suelen comportarse distinto en retención.
export const CUBOS = [
  { hasta: 5 * 60, nombre: "<5" },
  { hasta: 10 * 60, nombre: "5-10" },
  { hasta: 20 * 60, nombre: "10-20" },
  { hasta: Infinity, nombre: ">20" },
];
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

const AYUDA = `patrones.mjs — qué rasgos de tus videos se separan de lo normal en una métrica.

Uso:
  node patrones.mjs --libro memoria/videos.csv --metrica <métrica> [--rasgos a,b,c] [--json]

  --libro     el CSV de tus videos (memoria/videos.csv). Acepta coma o punto y coma, y coma decimal.
  --metrica   una de: ${METRICAS.join(", ")}
  --rasgos    columnas a comparar (por defecto: ${RASGOS.join(",")}).
              cubo_duracion sale de duracion_s; dia sale de fecha_publicacion.
  --json      salida en JSON.

Reglas: con menos de ${MINIMO_VIDEOS} videos con dato no hay patrón. Un grupo necesita ${MINIMO_GRUPO} videos o más
y separarse ${UMBRAL * 100} % o más de la mediana del resto. Confianza: 3 a 5 videos baja, 6 a 11 media, 12 o más alta.

Salida: 0 hay resultado · 1 todavía no hay datos suficientes o el libro no se puede leer · 2 error de uso.`;

/** Separa un renglón de CSV respetando comillas. */
function partir(linea, sep) {
  const campos = [];
  let actual = "";
  let comillas = false;
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i];
    if (comillas) {
      if (c === '"' && linea[i + 1] === '"') { actual += '"'; i++; }
      else if (c === '"') comillas = false;
      else actual += c;
    } else if (c === '"') comillas = true;
    else if (c === sep) { campos.push(actual); actual = ""; }
    else actual += c;
  }
  campos.push(actual);
  return campos.map((x) => x.trim());
}

/** Lee el CSV y devuelve una lista de objetos { columna: texto }. */
export function leerCsv(texto) {
  const lineas = texto.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim() !== "");
  if (lineas.length === 0) return [];
  const cab = lineas[0];
  // Si el encabezado trae más «;» que «,», el archivo es de punto y coma (export con configuración regional latina).
  const sep = (cab.match(/;/g) || []).length > (cab.match(/,/g) || []).length ? ";" : ",";
  const columnas = partir(cab, sep).map((c) => c.toLowerCase());
  return lineas.slice(1).map((l) => {
    const v = partir(l, sep);
    return Object.fromEntries(columnas.map((c, i) => [c, v[i] ?? ""]));
  });
}

/** Convierte «31,5», «31.5 %» o «1.234» en número. Devuelve null si no hay dato. */
export function numero(texto) {
  if (texto == null) return null;
  let t = String(texto).replace(/%/g, "").replace(/\s/g, "");
  if (t === "") return null;
  if (t.includes(",") && t.includes(".")) t = t.replace(/\./g, "").replace(",", "."); // 1.234,5 → 1234.5
  else if (t.includes(",")) t = t.replace(",", ".");
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export function mediana(valores) {
  const v = [...valores].sort((a, b) => a - b);
  if (v.length === 0) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

export function confianza(n) {
  for (const b of BANDAS) if (n >= b.desde) return b.nivel;
  return null;
}

function cubo(duracion) {
  const s = numero(duracion);
  if (s == null) return "";
  return CUBOS.find((c) => s < c.hasta).nombre;
}

function dia(fecha) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(fecha || "");
  if (!m) return "";
  return DIAS[new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay()];
}

function valorRasgo(fila, rasgo) {
  if (rasgo === "cubo_duracion") return cubo(fila.duracion_s);
  if (rasgo === "dia") return dia(fila.fecha_publicacion);
  return (fila[rasgo] || "").trim().toLowerCase();
}

const redondear = (n) => (n == null ? null : Math.round(n * 100) / 100);

/** Calcula lo normal y los patrones. Pura: no lee ni escribe archivos. */
export function analizar(filas, metrica, rasgos = RASGOS) {
  const con = [];
  const sinDato = [];
  for (const f of filas) {
    const v = numero(f[metrica]);
    if (v == null) sinDato.push(f.video || f.titulo || "(sin nombre)");
    else con.push({ fila: f, v });
  }
  const n = con.length;
  const porFormato = {};
  for (const { fila, v } of con) (porFormato[valorRasgo(fila, "formato") || "sin formato"] ||= []).push(v);
  const normal = {
    mediana: redondear(mediana(con.map((x) => x.v))),
    videos: n,
    por_formato: Object.fromEntries(Object.entries(porFormato).map(([k, vs]) => [k, { mediana: redondear(mediana(vs)), videos: vs.length }])),
  };
  if (n < MINIMO_VIDEOS) {
    return { ok: false, metrica, videos_con_dato: n, faltan: MINIMO_VIDEOS - n, confianza: null, normal, patrones: [], sin_dato: sinDato };
  }
  const nivel = confianza(n);
  const patrones = [];
  for (const rasgo of rasgos) {
    const grupos = new Map();
    for (const x of con) {
      const val = valorRasgo(x.fila, rasgo);
      if (!val) continue;
      if (!grupos.has(val)) grupos.set(val, []);
      grupos.get(val).push(x.v);
    }
    for (const [valor, vs] of grupos) {
      if (vs.length < MINIMO_GRUPO) continue;
      const resto = con.filter((x) => valorRasgo(x.fila, rasgo) !== valor).map((x) => x.v);
      if (resto.length === 0) continue;
      const mg = mediana(vs);
      const mr = mediana(resto);
      if (!mr) continue; // sin base distinta de cero no hay diferencia relativa que valga
      const dif = (mg - mr) / mr;
      if (Math.abs(dif) + 1e-9 < UMBRAL) continue;
      patrones.push({
        rasgo, valor, videos: vs.length,
        mediana_grupo: redondear(mg), mediana_resto: redondear(mr),
        diferencia_pct: Math.round(dif * 1000) / 10,
        sentido: dif > 0 ? "arriba" : "abajo",
        confianza: nivel,
      });
    }
  }
  patrones.sort((a, b) => Math.abs(b.diferencia_pct) - Math.abs(a.diferencia_pct));
  return { ok: true, metrica, videos_con_dato: n, faltan: 0, confianza: nivel, normal, patrones, sin_dato: sinDato };
}

function usoMal(msg) {
  const e = new Error(msg);
  e.uso = true;
  return e;
}

export function leerArgs(argv) {
  const op = { rasgos: RASGOS, json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const sig = () => {
      const v = argv[++i];
      if (v == null || v.startsWith("--")) throw usoMal(`a ${a} le falta su valor`);
      return v;
    };
    if (a === "--help" || a === "-h") op.ayuda = true;
    else if (a === "--json") op.json = true;
    else if (a === "--libro") op.libro = sig();
    else if (a === "--metrica") op.metrica = sig();
    else if (a === "--rasgos") op.rasgos = sig().split(",").map((x) => x.trim()).filter(Boolean);
    else throw usoMal(`no conozco la opción ${a}`);
  }
  if (op.ayuda) return op;
  if (!op.libro) throw usoMal("falta --libro (la ruta de memoria/videos.csv)");
  if (!op.metrica) throw usoMal("falta --metrica");
  if (!METRICAS.includes(op.metrica)) throw usoMal(`métrica desconocida: ${op.metrica}. Usa una de: ${METRICAS.join(", ")}`);
  return op;
}

function texto(r) {
  const l = [];
  l.push(`Métrica: ${r.metrica} · videos con dato: ${r.videos_con_dato}${r.confianza ? ` · confianza: ${r.confianza}` : ""}`);
  if (r.normal.mediana != null) l.push(`Lo normal: mediana ${r.normal.mediana}`);
  if (!r.ok) l.push(`Todavía no hay patrón: faltan ${r.faltan} videos con dato.`);
  else if (r.patrones.length === 0) l.push(`Ningún rasgo se separa ${UMBRAL * 100} % o más del resto.`);
  for (const p of r.patrones) {
    l.push(`- ${p.rasgo} = ${p.valor} (${p.videos} videos): mediana ${p.mediana_grupo} contra ${p.mediana_resto} del resto · ${p.diferencia_pct > 0 ? "+" : ""}${p.diferencia_pct} %`);
  }
  if (r.sin_dato.length) l.push(`Sin dato (${r.sin_dato.length}): ${r.sin_dato.join(", ")}`);
  return l.join("\n") + "\n";
}

export function main(argv) {
  let op;
  try {
    op = leerArgs(argv);
  } catch (e) {
    process.stderr.write(`Error: ${e.message}\nPrueba con --help.\n`);
    return 2;
  }
  if (op.ayuda) {
    process.stdout.write(AYUDA + "\n");
    return 0;
  }
  let filas;
  try {
    filas = leerCsv(fs.readFileSync(path.resolve(op.libro), "utf8"));
  } catch (e) {
    process.stderr.write(`No pude leer el libro ${op.libro}: ${e.code === "ENOENT" ? "no existe" : e.message}\n`);
    return 1;
  }
  const r = analizar(filas, op.metrica, op.rasgos);
  process.stdout.write(op.json ? JSON.stringify(r, null, 2) + "\n" : texto(r));
  return r.ok ? 0 : 1;
}

if (process.argv[1] && fs.realpathSync(path.resolve(process.argv[1])) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = main(process.argv.slice(2));
}
