#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// titulo.mjs: revisa el título de un video de YouTube (y, si se da, el texto de su miniatura) con siete revisiones que
// suman hasta 100, más la regla de YouTube de 100 caracteres. Dice la forma del título (lista, cómo, pregunta…).
// Canon en scripts/comun/; copias en las skills empaque, referentes y auditoria. Sin red, sin dependencias.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { leerArgs, correr, imprimir, normalizar, palabras, contenido, raiz, cargarLexico, ErrorDeUso, ErrorDeDatos } from "./comun.mjs";

// Regla de YouTube: el título admite como máximo 100 caracteres. Pasarse es error y puntaje 0.
export const MAX_YOUTUBE = 100;
// Puntos de cada revisión (suman 100). Promesa al frente y concreto pesan más (20) porque deciden el clic; humo y largo
// 15 porque restan confianza o se cortan; mayúsculas, gancho y limpieza 10 porque son detalles que se arreglan rápido.
export const PUNTOS = { promesa_al_frente: 20, concreto: 20, sin_humo: 15, largo: 15, mayusculas: 10, gancho: 10, limpio: 10 };
// Por qué 50 caracteres visibles: zona conservadora, porque el corte cambia según el aparato; por eso es opción y aviso.
export const VISIBLE = 50;
// Largo: de 15 a 55 caracteres, 15 puntos (55 deja margen bajo el corte para palabras largas); de 56 a 70, 8; menos
// de 15 o más de 70 (se corta en casi cualquier pantalla), 0.
export const LARGO_MIN = 15;
export const LARGO_BIEN = 55;
export const LARGO_TOPE = 70;
// La promesa va en las primeras 4 palabras: es lo que se lee antes de decidir.
export const PALABRAS_FRENTE = 4;
// Una promesa necesita al menos 2 palabras de contenido (de qué y qué pasa); con una sola es una etiqueta, no promesa.
export const MIN_CONTENIDO_PROMESA = 2;
// Una sola palabra en mayúsculas sirve de acento; dos ya compiten. Solo cuentan las de 4 letras o más.
export const MAX_GRITOS = 1;
export const LETRAS_GRITO = 4;
// Humo: ninguno; palabras vagas: como máximo una.
export const MAX_VAGAS = 1;
// Miniatura: 18 caracteres es lo que sigue legible cuando la miniatura se ve del tamaño de un pulgar.
export const MINIATURA_MAX = 18;
// Veredictos. Por qué 75 y 50: «listo» exige fallar como mucho una revisión grande; bajo 50 fallan tres o más.
export const LISTO = 75;
export const A_PULIR = 50;

const AYUDA = `titulo.mjs: revisa el título de un video de YouTube (y el texto de su miniatura) de 0 a 100.

Uso:
  node titulo.mjs (--titulo "…" [--miniatura "…"] | --archivo <txt>) [--visible ${VISIBLE}] [--lexico <json>] [--json]

  --titulo     un título.
  --miniatura  el texto de la miniatura que va con ese título.
  --archivo    un par por renglón: «título || TEXTO DE MINIATURA || idea visual» (la miniatura y la idea son opcionales).
  --visible    cuántos caracteres se alcanzan a leer (cambia según el aparato).
  --lexico     tu léxico personal (memoria/lexico.json).
  --json       imprime el resultado en JSON.

Revisiones (puntos): promesa al frente (20) · concreto (20) · sin humo (15) · largo (15) · mayúsculas (10) ·
gancho (10) · limpio (10). Regla de YouTube: más de ${MAX_YOUTUBE} caracteres es error.
Veredicto: listo ≥ ${LISTO} · a pulir ${A_PULIR} a ${LISTO - 1} · rehacer < ${A_PULIR}.

Salida: 0 si el mejor queda en «listo» o «a pulir» · 1 si todos quedan en «rehacer» o alguno pasa de ${MAX_YOUTUBE}
caracteres · 2 error de uso.`;

function plano(t) {
  return String(t ?? "").toLowerCase().replace(/ñ/g, "\u0001").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\u0001/g, "ñ");
}
function veces(norm, expresion) {
  const e = normalizar(expresion);
  if (!e) return 0;
  const hay = ` ${norm} `;
  let n = 0;
  let i = hay.indexOf(` ${e} `);
  while (i >= 0) { n++; i = hay.indexOf(` ${e} `, i + 1); }
  return n;
}
const contar = (norm, lista) => (lista || []).reduce((s, x) => s + veces(norm, x), 0);
const RE_EMOJI = /\p{Extended_Pictographic}/gu;
const largoVisible = (t) => [...String(t)].length;

/** Forma del título según lexico.formas_titulo (la primera que casa) o «otra». */
export function formaTitulo(titulo, lexico) {
  const lex = lexico || cargarLexico();
  const p = plano(String(titulo ?? "").trim());
  for (const f of lex.formas_titulo || []) {
    if ((f.patrones || []).some((re) => { try { return new RegExp(re, "u").test(p); } catch { return false; } })) return f.id;
  }
  return "otra";
}

/** Palabras de contenido útiles para una promesa: sin vacías, sin vagas y sin aperturas lentas. */
function contenidoPromesa(texto, lex) {
  const vagas = new Set((lex.vagas || []).map(normalizar));
  const lentas = new Set((lex.aperturas_lentas || []).map(normalizar).filter((x) => !x.includes(" ")));
  return contenido(palabras(texto), lex).filter((w) => !vagas.has(w) && !lentas.has(w));
}

function tieneCifra(texto, lex) {
  if (/\d/.test(texto)) return true;
  return contar(normalizar(texto), lex.numeros_palabra) > 0;
}

function nombrePropio(texto, lex) {
  const ws = String(texto).match(/[\p{L}\p{N}]+/gu) || [];
  const siglas = new Set((lex.siglas_permitidas || []).map((s) => s.toUpperCase()));
  // Una mayúscula que no abre el título y no es una palabra gritada (toda en mayúsculas) suele ser un nombre propio.
  if (ws.slice(1).some((w) => /^\p{Lu}\p{Ll}/u.test(w) || siglas.has(w))) return true;
  const norm = normalizar(texto);
  return (lex.nombres_propios || []).some((n) => veces(norm, n) > 0);
}

function pareados(t, abre, cierra) {
  let n = 0;
  for (const ch of t) {
    if (ch === abre) n++;
    else if (ch === cierra) { n--; if (n < 0) return false; }
  }
  return n === 0;
}

/** Revisa un título (y su miniatura). Devuelve { total, veredicto, forma, revisiones, caracteres, visible, … }. */
export function evaluarTitulo(titulo, { miniatura, visible = VISIBLE, lexico } = {}) {
  const lex = lexico || cargarLexico();
  const t = String(titulo ?? "").trim();
  const caracteres = largoVisible(t);
  const errores = [];
  const avisos = [];
  const forma = formaTitulo(t, lex);
  const vis = [...t].slice(0, visible).join("");
  const r = { titulo: t, total: 0, veredicto: "rehacer", forma, caracteres, visible: vis, revisiones: {}, errores, avisos };
  if (!t) { errores.push("el título está vacío"); return r; }
  if (caracteres > MAX_YOUTUBE) {
    errores.push(`YouTube no acepta títulos de más de ${MAX_YOUTUBE} caracteres (tiene ${caracteres})`);
    return conMiniatura(r, t, miniatura, lex);
  }
  const norm = normalizar(t);
  const ws = palabras(t);

  // promesa_al_frente
  const cont = contenidoPromesa(t, lex);
  const frente = ws.slice(0, PALABRAS_FRENTE);
  const contFrente = new Set(contenidoPromesa(frente.join(" "), lex));
  const abreLento = (lex.aperturas_lentas || []).some((a) => (` ${ws.slice(0, PALABRAS_FRENTE).join(" ")} `).startsWith(` ${normalizar(a)} `));
  const hayPromesa = cont.length >= MIN_CONTENIDO_PROMESA || (cont.length >= 1 && tieneCifra(t, lex));
  const alFrente = !abreLento && hayPromesa && (contFrente.size > 0 || frente.some((w) => /\d/.test(w)) || contar(frente.join(" "), lex.numeros_palabra) > 0);
  let promesa = 0;
  if (alFrente) {
    promesa = caracteres <= visible ? PUNTOS.promesa_al_frente : PUNTOS.promesa_al_frente / 2;
    if (caracteres > visible) avisos.push(`pasa de ${visible} caracteres: en algunos aparatos se corta en «${vis}…»`);
  }

  // concreto: cifra, nombre propio, año o cantidad
  const concreto = tieneCifra(t, lex) || nombrePropio(t, lex) || contar(norm, lex.unidades) > 0 ? PUNTOS.concreto : 0;

  // sin_humo
  const humo = (lex.humo || []).filter((h) => veces(norm, h) > 0);
  const nVagas = contar(norm, lex.vagas);
  const sin_humo = humo.length === 0 && nVagas <= MAX_VAGAS ? PUNTOS.sin_humo : 0;
  if (humo.length) avisos.push(`humo: ${humo.map((h) => `«${h}»`).join(", ")} promete sin decir qué`);

  // largo
  const largo = caracteres >= LARGO_MIN && caracteres <= LARGO_BIEN ? PUNTOS.largo : caracteres > LARGO_BIEN && caracteres <= LARGO_TOPE ? 8 : 0;

  // mayusculas
  const permitidas = new Set([...(lex.siglas_permitidas || []), ...(lex.nombres_propios || [])].map((s) => String(s).toUpperCase()));
  const gritos = (t.match(/[\p{L}]+/gu) || []).filter((w) => [...w].length >= LETRAS_GRITO && w === w.toUpperCase() && w !== w.toLowerCase() && !permitidas.has(w));
  const mayusculas = gritos.length <= MAX_GRITOS ? PUNTOS.mayusculas : 0;

  // gancho
  const gancho = contar(norm, lex.tension) + contar(norm, lex.intriga) > 0 ? PUNTOS.gancho : 0;

  // limpio
  const problemas = [];
  if (!pareados(t, "¿", "?")) problemas.push("signos «¿?» sin pareja");
  if (!pareados(t, "¡", "!")) problemas.push("signos «¡!» sin pareja");
  if (/[^.]\.$/.test(t) || t === ".") problemas.push("punto final");
  if (/ {2,}/.test(t)) problemas.push("espacios dobles");
  if (/!!|\?\?/.test(t)) problemas.push("«!!» o «??»");
  if ((t.match(RE_EMOJI) || []).length > 1) problemas.push("más de un emoji");
  const limpio = problemas.length ? 0 : PUNTOS.limpio;
  if (problemas.length) avisos.push(`limpieza: ${problemas.join(", ")}`);

  r.revisiones = { promesa_al_frente: promesa, concreto, sin_humo, largo, mayusculas, gancho, limpio };
  r.total = Math.round(Object.values(r.revisiones).reduce((s, x) => s + x, 0));
  r.veredicto = r.total >= LISTO ? "listo" : r.total >= A_PULIR ? "a pulir" : "rehacer";
  // Una promesa de humo («garantizado», «dinero fácil», «viral») no sale como «listo» aunque el resto sume: es justo
  // lo que la voz del canal prohíbe, y un título así se reescribe antes de usarse.
  if (humo.length && r.veredicto === "listo") r.veredicto = "a pulir";
  return conMiniatura(r, t, miniatura, lex);
}

function conMiniatura(r, t, miniatura, lex) {
  if (miniatura === undefined || miniatura === null || !String(miniatura).trim()) return r;
  const m = String(miniatura).trim();
  const raicesT = new Set(contenido(palabras(t), lex).map(raiz));
  const palM = contenido(palabras(m), lex).map(raiz);
  const todasM = palabras(m).map(raiz);
  const eco = [...new Set(palM.filter((x) => raicesT.has(x)))];
  const nuevas = todasM.filter((x) => !new Set(palabras(t).map(raiz)).has(x));
  r.miniatura = {
    texto: m,
    miniatura_largo: largoVisible(m),
    eco,
    complemento: todasM.length ? Math.round((nuevas.length / todasM.length) * 100) : 0,
  };
  if (r.miniatura.miniatura_largo > MINIATURA_MAX) r.avisos.push(`la miniatura tiene ${r.miniatura.miniatura_largo} caracteres: pasa de ${MINIATURA_MAX} y no se lee en chico`);
  if (eco.length) r.avisos.push(`la miniatura repite el título (${eco.join(", ")}): mejor que lo complete`);
  return r;
}

/** Un par por renglón: «título || MINIATURA || idea visual». */
export function leerPares(texto) {
  return String(texto ?? "").replace(/^﻿/, "").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#")).map((l) => {
    const [titulo, miniatura, idea] = l.split("||").map((x) => x.trim());
    return { titulo, miniatura: miniatura || undefined, idea: idea || undefined };
  });
}

export function evaluarVarios(pares, opciones = {}) {
  const resultados = pares.map((p) => ({ ...evaluarTitulo(p.titulo, { ...opciones, miniatura: p.miniatura }), ...(p.idea ? { idea: p.idea } : {}) }));
  const largos = resultados.some((r) => r.caracteres > MAX_YOUTUBE);
  const mejor = resultados.reduce((m, r) => (!m || r.total > m.total ? r : m), null);
  return { resultados, mejor: mejor ? mejor.titulo : null, pasa: !largos && !!mejor && mejor.veredicto !== "rehacer" };
}

function aTexto(r) {
  const l = [];
  r.resultados.forEach((x, i) => {
    l.push(`${i + 1}. [${x.veredicto}] ${x.total}/100 · forma ${x.forma} · ${x.caracteres} caracteres`);
    l.push(`   «${x.titulo}»${x.miniatura ? `  +  miniatura «${x.miniatura.texto}»` : ""}`);
    if (Object.keys(x.revisiones).length) l.push(`   ${Object.entries(x.revisiones).map(([k, v]) => `${k} ${v}`).join(" · ")}`);
    for (const e of x.errores) l.push(`   error: ${e}`);
    for (const a of x.avisos) l.push(`   aviso: ${a}`);
  });
  return l.join("\n");
}

const ESQUEMA = { "--titulo": "texto", "--miniatura": "texto", "--archivo": "texto", "--visible": "numero", "--lexico": "texto", "--json": "bandera" };

export function principal(argv) {
  const { op, pos } = leerArgs(argv, ESQUEMA);
  if (op.ayuda) { process.stdout.write(AYUDA + "\n"); return 0; }
  if (pos.length) throw new ErrorDeUso(`argumento de más: ${pos[0]}`);
  if (!op.titulo && !op.archivo) throw new ErrorDeUso("falta --titulo o --archivo");
  if (op.titulo && op.archivo) throw new ErrorDeUso("usa --titulo o --archivo, no los dos");
  if (op.visible !== undefined && !(op.visible > 0)) throw new ErrorDeUso("--visible necesita un número mayor que 0");
  let pares;
  if (op.archivo) {
    if (!fs.existsSync(op.archivo)) throw new ErrorDeDatos(`no encuentro el archivo: ${op.archivo}`);
    pares = leerPares(fs.readFileSync(op.archivo, "utf8"));
    if (!pares.length) throw new ErrorDeDatos("el archivo no trae títulos");
  } else pares = [{ titulo: op.titulo, miniatura: op.miniatura }];
  const r = evaluarVarios(pares, { visible: op.visible ?? VISIBLE, lexico: cargarLexico(op.lexico) });
  imprimir(r, { json: op.json, texto: aTexto });
  return r.pasa ? 0 : 1;
}

if (process.argv[1] && fs.realpathSync(path.resolve(process.argv[1])) === fs.realpathSync(fileURLToPath(import.meta.url))) correr(principal);
