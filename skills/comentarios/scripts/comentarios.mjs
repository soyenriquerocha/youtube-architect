#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// comentarios.mjs: trae (con la YouTube Data API y la llave de la persona), ordena en cajones y mide las respuestas a
// los comentarios de un video. Nunca publica nada. Solo librería estándar de Node >= 20 más la copia local de comun.mjs.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cargarLexico, normalizar, similitud, leerLlave, pedirYouTube, hoy, ErrorDeUso, ErrorDeDatos } from "./comun.mjs";

const AYUDA = `comentarios.mjs: ordena los comentarios de un video y revisa tus respuestas. No publica nada.

Uso:
  node comentarios.mjs llave
      Dice si la llave de YouTube (YOUTUBE_API_KEY) está configurada. Nunca imprime su valor. Sale 0 sí · 1 no.
  node comentarios.mjs traer --video <id|enlace> [--paginas 2] [--salida <carpeta>] [--offline] [--json]
      Trae los comentarios con la YouTube Data API v3 (1 unidad de cuota por página de 100). Del enlace solo se
      saca el id; no se abre ninguna página. Guarda <carpeta>/datos.json.
  node comentarios.mjs ordenar --datos <datos.json|comentarios.txt> [--lexico <json>] [--json]
      Asigna un cajón a cada comentario: sensible, ruido, correccion, idea, pregunta, agradecimiento o sin-cajon,
      y encuentra la pregunta más repetida.
  node comentarios.mjs medir <respuestas.md> [--json]
      Revisa la tabla | comentario | respuesta |: cada respuesta con 220 caracteres o menos y 2 oraciones o menos.

comentarios.txt: uno por renglón; opcional «autor | me gusta | texto».
Salida: 0 bien · 1 no pasa (sin llave, sin red, archivo vacío o respuestas largas) · 2 error de uso.
`;

// Orden de prioridad: primero lo que más cuesta equivocar (contestarle a alguien en crisis como si fuera una duda,
// o contestarle a un estafador), al final lo que menos.
export const PRIORIDAD = ["sensible", "ruido", "correccion", "idea", "pregunta", "agradecimiento"];
// 0.6: junta «¿qué micrófono usas?» con «¿cuál micrófono usas para grabar?» sin juntar preguntas distintas.
export const UMBRAL_PARECIDAS = 0.6;
// 220 caracteres se leen completos en YouTube sin abrir «más».
export const MAX_CARACTERES = 220;
// Dos oraciones: la primera contesta, la segunda (opcional) agrega o pregunta de vuelta.
export const MAX_ORACIONES = 2;
// 2 páginas de 100 = hasta 200 comentarios por 2 unidades de cuota: los más relevantes, sin gastar de más.
export const PAGINAS = 2;
// Por debajo de 3 repeticiones puede ser alguien que comentó dos veces; 3 o más ya es una cadena.
export const REPETIDO_RUIDO = 3;
// El máximo de páginas que se aceptan: 10 páginas = 1 000 comentarios, más de lo que se contesta a mano.
const MAX_PAGINAS = 10;

const RE_ENLACE = /(https?:\/\/|www\.)\S+/i;
const RE_ID = /^[A-Za-z0-9_-]{11}$/;

export function idDeVideo(entrada) {
  const t = String(entrada ?? "").trim();
  if (RE_ID.test(t)) return t;
  const m = t.match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([A-Za-z0-9_-]{11})/);
  if (m) return m[1];
  throw new ErrorDeUso(`no reconozco el id del video en «${t}»`);
}

// ---------- traer ----------
export async function traer({ video, paginas = PAGINAS, offline = false, pedir, llave, cwd = process.cwd() } = {}) {
  const id = idDeVideo(video);
  const plan = { video: id, paginas, unidades: paginas, llamada: "commentThreads?part=snippet&order=relevance&maxResults=100" };
  if (offline || process.env.ARQ_SIN_RED === "1") {
    throw Object.assign(new ErrorDeDatos(`sin red (--offline o ARQ_SIN_RED=1). Plan: ${paginas} llamada(s) a ${plan.llamada}, ${paginas} unidad(es) de cuota`), { plan });
  }
  const clave = llave ?? leerLlave("YOUTUBE_API_KEY", cwd);
  if (!clave) throw new ErrorDeDatos("falta la llave de YouTube: ponla en .env como YOUTUBE_API_KEY (cómo sacarla: references/api.md de la skill referentes)");
  const comentarios = [];
  let token;
  let usadas = 0;
  for (let p = 0; p < paginas; p++) {
    const parametros = { part: "snippet", videoId: id, order: "relevance", maxResults: 100, textFormat: "plainText" };
    if (token) parametros.pageToken = token;
    const r = await pedirYouTube("commentThreads", parametros, { pedir, llave: clave });
    usadas++;
    for (const it of r.items || []) {
      const s = it.snippet?.topLevelComment?.snippet || {};
      comentarios.push({
        autor: s.authorDisplayName || "",
        texto: s.textDisplay || s.textOriginal || "",
        me_gusta: Number(s.likeCount) || 0,
        respuestas: Number(it.snippet?.totalReplyCount) || 0,
        publicado: s.publishedAt || "",
      });
    }
    token = r.nextPageToken;
    if (!token) break;
  }
  return { consultado: hoy(), fuente: "YouTube Data API v3", unidades: usadas, video: id, comentarios };
}

// ---------- leer comentarios ----------
export function leerComentarios(texto) {
  const t = String(texto ?? "").replace(/^﻿/, "").trim();
  if (!t) throw new ErrorDeDatos("el archivo de comentarios está vacío");
  if (t.startsWith("{") || t.startsWith("[")) {
    let j;
    try {
      j = JSON.parse(t);
    } catch {
      throw new ErrorDeDatos("el archivo parece JSON pero no se puede leer");
    }
    const lista = Array.isArray(j) ? j : j.comentarios;
    if (!Array.isArray(lista) || !lista.length) throw new ErrorDeDatos("el JSON no trae comentarios");
    return lista.map((c) => (typeof c === "string" ? { autor: "", texto: c, me_gusta: 0 } : { autor: c.autor || "", texto: String(c.texto || ""), me_gusta: Number(c.me_gusta) || 0 }));
  }
  return t.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const partes = l.split(" | ");
    if (partes.length >= 3 && /^\d+$/.test(partes[1].trim())) return { autor: partes[0].trim(), me_gusta: Number(partes[1]), texto: partes.slice(2).join(" | ").trim() };
    return { autor: "", texto: l, me_gusta: 0 };
  });
}

// ---------- ordenar ----------
function contarSenales(textoCrudo, lista) {
  const norm = ` ${normalizar(textoCrudo)} `;
  const halladas = [];
  for (const s of lista || []) {
    const n = normalizar(s);
    if (!n) {
      if (s.trim() && textoCrudo.includes(s.trim())) halladas.push(s.trim());
      continue;
    }
    // Borde a la izquierda y no a la derecha: así «suicid» encuentra «suicidio» y «deuda» encuentra «deudas».
    if (norm.includes(` ${n}`)) halladas.push(s);
  }
  return halladas;
}

const soloSimbolos = (t) => !/[\p{L}\p{N}]/u.test(t) && t.trim().length > 0;

export function ordenar(lista, lexico) {
  const lex = lexico ?? cargarLexico();
  const cajonesLex = lex.comentarios || {};
  const repeticiones = new Map();
  for (const c of lista) {
    const k = normalizar(c.texto);
    if (k) repeticiones.set(k, (repeticiones.get(k) || 0) + 1);
  }

  const salida = lista.map((c, i) => {
    const senales = {};
    for (const caj of PRIORIDAD) senales[caj] = contarSenales(c.texto, cajonesLex[caj]);
    if (c.texto.includes("?") && !senales.pregunta.includes("?")) senales.pregunta.push("?");
    if (RE_ENLACE.test(c.texto)) senales.ruido.push("enlace");
    if (soloSimbolos(c.texto)) senales.ruido.push("solo emojis o signos");
    if ((repeticiones.get(normalizar(c.texto)) || 0) >= REPETIDO_RUIDO) senales.ruido.push(`repetido ${REPETIDO_RUIDO} veces o más`);

    const cuentas = PRIORIDAD.map((k) => senales[k].length);
    const elegido = PRIORIDAD.find((k) => senales[k].length > 0) || "sin-cajon";
    const max = Math.max(...cuentas);
    const empatados = cuentas.filter((n) => n === max).length;
    const dudoso = max === 0 || (empatados > 1 && elegido !== "sensible" && elegido !== "ruido");
    const conSenales = Object.fromEntries(Object.entries(senales).filter(([, v]) => v.length));
    return { n: i + 1, autor: c.autor || "", texto: c.texto, me_gusta: c.me_gusta || 0, cajon: elegido, dudoso, senales: conSenales };
  });

  // Agrupa preguntas parecidas, de la más votada a la menos.
  const preguntas = salida.filter((c) => c.cajon === "pregunta").sort((a, b) => b.me_gusta - a.me_gusta);
  const grupos = [];
  for (const p of preguntas) {
    const g = grupos.find((x) => similitud(x.texto, p.texto, lex) >= UMBRAL_PARECIDAS);
    if (g) {
      g.veces++;
      g.ejemplos.push(p.n);
    } else grupos.push({ texto: p.texto, veces: 1, ejemplos: [p.n] });
  }
  grupos.sort((a, b) => b.veces - a.veces);

  const porCajon = Object.fromEntries([...PRIORIDAD, "sin-cajon"].map((k) => [k, 0]));
  for (const c of salida) porCajon[c.cajon]++;
  return {
    total: salida.length,
    por_cajon: porCajon,
    dudosos: salida.filter((c) => c.dudoso).length,
    pregunta_mas_repetida: grupos[0] || null,
    grupos_de_preguntas: grupos,
    ideas: salida.filter((c) => c.cajon === "idea").map((c) => c.texto),
    comentarios: salida,
  };
}

// ---------- medir ----------
export function oracionesDe(t) {
  return String(t).split(/(?<=[.!?…])\s+/).map((x) => x.trim()).filter((x) => /[\p{L}\p{N}]/u.test(x));
}

export function medir(markdown) {
  const filas = [];
  for (const linea of String(markdown).split(/\r?\n/)) {
    const l = linea.trim();
    if (!l.startsWith("|")) continue;
    const celdas = l.replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
    if (celdas.length < 2) continue;
    if (celdas.every((c) => /^:?-{2,}:?$/.test(c))) continue;
    if (/^respuesta$/i.test(celdas[celdas.length - 1])) continue;
    filas.push({ comentario: celdas[0], respuesta: celdas[celdas.length - 1] });
  }
  if (!filas.length) throw new ErrorDeDatos("no encontré una tabla | comentario | respuesta |");
  const revisadas = filas.map((f) => {
    const caracteres = [...f.respuesta].length;
    const oraciones = oracionesDe(f.respuesta).length;
    const problemas = [];
    if (caracteres > MAX_CARACTERES) problemas.push(`${caracteres} caracteres (máximo ${MAX_CARACTERES})`);
    if (oraciones > MAX_ORACIONES) problemas.push(`${oraciones} oraciones (máximo ${MAX_ORACIONES})`);
    return { ...f, caracteres, oraciones, ok: problemas.length === 0, problemas };
  });
  return { pasa: revisadas.every((r) => r.ok), respuestas: revisadas };
}

// ---------- CLI ----------
export function leerArgs(argv) {
  const [sub, ...resto] = argv;
  const op = { sub, pos: [] };
  if (!sub) throw new ErrorDeUso("falta el subcomando: llave, traer, ordenar o medir");
  if (sub === "--help" || sub === "-h") return { ...op, ayuda: true };
  if (!["llave", "traer", "ordenar", "medir"].includes(sub)) throw new ErrorDeUso(`subcomando desconocido: ${sub}. Usa llave, traer, ordenar o medir`);
  for (let i = 0; i < resto.length; i++) {
    const a = resto[i];
    const sig = () => {
      const v = resto[++i];
      if (v === undefined || v.startsWith("--")) throw new ErrorDeUso(`a ${a} le falta su valor`);
      return v;
    };
    if (a === "--help" || a === "-h") op.ayuda = true;
    else if (a === "--json") op.json = true;
    else if (a === "--offline") op.offline = true;
    else if (a === "--video" && sub === "traer") op.video = sig();
    else if (a === "--salida" && sub === "traer") op.salida = sig();
    else if (a === "--paginas" && sub === "traer") {
      op.paginas = Number(sig());
      if (!Number.isInteger(op.paginas) || op.paginas < 1 || op.paginas > MAX_PAGINAS) throw new ErrorDeUso(`--paginas va de 1 a ${MAX_PAGINAS}`);
    } else if (a === "--datos" && sub === "ordenar") op.datos = sig();
    else if (a === "--lexico" && sub === "ordenar") op.lexico = sig();
    else if (a.startsWith("-")) throw new ErrorDeUso(`opción desconocida para ${sub}: ${a}`);
    else op.pos.push(a);
  }
  if (op.ayuda) return op;
  if (sub === "traer" && !op.video) throw new ErrorDeUso("falta --video");
  if (sub === "ordenar" && !op.datos) throw new ErrorDeUso("falta --datos");
  if (sub === "medir" && op.pos.length !== 1) throw new ErrorDeUso("falta la ruta de respuestas.md");
  return op;
}

function leer(ruta) {
  try {
    return fs.readFileSync(path.resolve(ruta), "utf8");
  } catch (e) {
    throw new ErrorDeDatos(`no pude leer ${ruta}: ${e.code === "ENOENT" ? "no existe" : e.message}`);
  }
}

const out = (op, r, txt) => process.stdout.write(op.json ? JSON.stringify(r, null, 2) + "\n" : txt);

export async function principal(argv = process.argv.slice(2), { pedir } = {}) {
  try {
    const op = leerArgs(argv);
    if (op.ayuda) {
      process.stdout.write(AYUDA);
      return 0;
    }
    if (op.sub === "llave") {
      const hay = Boolean(leerLlave("YOUTUBE_API_KEY", process.cwd()));
      out(op, { llave: hay }, hay ? "sí: la llave de YouTube está configurada\n" : "no: falta (ponla en .env como YOUTUBE_API_KEY=; cómo sacarla: references/api.md de la skill referentes)\n");
      return hay ? 0 : 1;
    }
    if (op.sub === "traer") {
      const datos = await traer({ video: op.video, paginas: op.paginas ?? PAGINAS, offline: op.offline, pedir });
      if (op.salida) {
        fs.mkdirSync(path.resolve(op.salida), { recursive: true });
        fs.writeFileSync(path.join(path.resolve(op.salida), "datos.json"), JSON.stringify(datos, null, 2) + "\n");
      }
      out(op, datos, `Traje ${datos.comentarios.length} comentarios del video ${datos.video} (${datos.unidades} unidad(es) de cuota).${op.salida ? ` Guardados en ${path.join(op.salida, "datos.json")}.` : ""}\n`);
      return 0;
    }
    if (op.sub === "ordenar") {
      const r = ordenar(leerComentarios(leer(op.datos)), cargarLexico(op.lexico));
      const l = [`${r.total} comentarios · ${r.dudosos} dudosos`];
      for (const [k, v] of Object.entries(r.por_cajon)) l.push(`  ${k}: ${v}`);
      if (r.pregunta_mas_repetida) l.push(`Pregunta más repetida (${r.pregunta_mas_repetida.veces}): ${r.pregunta_mas_repetida.texto}`);
      out(op, r, l.join("\n") + "\n");
      return 0;
    }
    const r = medir(leer(op.pos[0]));
    const l = [r.pasa ? "Todas las respuestas cumplen." : "Hay respuestas que no cumplen:"];
    for (const x of r.respuestas.filter((y) => !y.ok)) l.push(`  «${x.respuesta.slice(0, 60)}…»: ${x.problemas.join(", ")}`);
    out(op, r, l.join("\n") + "\n");
    return r.pasa ? 0 : 1;
  } catch (e) {
    if (e instanceof ErrorDeUso) {
      process.stderr.write(`Error de uso: ${e.message}\nMira: node comentarios.mjs --help\n`);
      return 2;
    }
    if (e instanceof ErrorDeDatos) {
      process.stderr.write(`No pasa: ${e.message}\n`);
      return 1;
    }
    throw e;
  }
}

if (process.argv[1] && fs.realpathSync(path.resolve(process.argv[1])) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  principal().then((c) => {
    process.exitCode = c;
  });
}
