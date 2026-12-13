#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// gancho.mjs: puntúa el gancho (los primeros segundos) de un video de YouTube en español con seis señales medibles y
// devuelve un veredicto, su tipo, la señal más floja y cuánto dura a tu ritmo de habla. Canon en scripts/comun/;
// copias en las skills guion, shorts y auditoria. Sin red, sin dependencias: solo librería estándar de Node >= 20.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { leerArgs, correr, imprimir, normalizar, palabras, contenido, raiz, cargarLexico, ErrorDeUso, ErrorDeDatos } from "./comun.mjs";

// Pesos de las seis señales (suman 100). Por qué: «concreto» e «intriga» pesan más (22) porque es lo que el gancho no
// puede delegar ni al título ni a la edición; «tension» 18 porque da motivo para quedarse pero no todos los temas la
// tienen; «para_ti» y «arranque» 14; «ritmo» 10 porque el largo se arregla en la edición. Son valores de partida
// nuestros: si memoria/lexico.json trae «pesos_gancho» que suman 100, los reemplazan.
export const PESOS = { concreto: 22, intriga: 22, tension: 18, para_ti: 14, arranque: 14, ritmo: 10 };
// Tabla de saturación para las señales que cuentan aciertos: el primero vale más que los siguientes; repetir «tú» diez
// veces no infla el puntaje. 0 → 0, 1 → 6, 2 → 8, 3 o más → 10.
export const SATURACION = [0, 6, 8, 10];
// Por qué 165 palabras por minuto: punto medio del habla conversacional en español; se reemplaza por tu ritmo medido.
export const PPM = 165;
// Ventana de duración del gancho. Por qué 6 a 14 s: menos no alcanza para promesa y prueba; más ya es introducción.
// De 4 a 6 o de 14 a 20 s se tolera (6 puntos); fuera de eso, 2.
export const RITMO_IDEAL = [6, 14];
export const RITMO_TOLERADO = [4, 20];
// Primera oración: hasta 18 palabras se dice de un tirón; de 19 a 28 ya pide aire; más de 28 es un párrafo.
export const ORACION_CORTA = 18;
export const ORACION_LARGA = 28;
// Por qué 6 palabras: lo que se dice en los primeros dos segundos; un saludo ahí ya gastó el arranque.
export const VENTANA_APERTURA = 6;
// Por qué 8 palabras: si te hablan de tú desde la primera frase, el gancho ya es tuyo (+2 puntos en «para_ti»).
export const VENTANA_PARA_TI = 8;
// Cada palabra vaga resta 2 puntos a «concreto»: una sola ya diluye una cifra.
export const RESTA_VAGA = 2;
// Un cierre después de la intriga («porque», «por eso») resta 4: la respuesta ya quedó dicha y no hay por qué quedarse.
export const RESTA_CIERRE = 4;
// Cuántos nombres propios cuentan como concreto, como máximo: más no hacen el gancho más concreto, solo más largo.
export const MAX_NOMBRES = 2;
// Veredictos. Por qué 68 y 45: con seis señales, 68 exige ir bien en al menos cuatro; bajo 45 falla la mayoría.
export const LISTO = 68;
export const A_PULIR = 45;

const CONSEJOS = {
  concreto: "Pon una cifra, un nombre o una cantidad que se pueda comprobar, y quita los adjetivos vagos.",
  intriga: "Abre una pregunta que solo el video contesta, y no la respondas dentro del mismo gancho.",
  tension: "Di qué se pierde o qué sale mal si no se hace bien: un error, un costo, un riesgo.",
  para_ti: "Háblale a quien mira: «tú», «te», «tu», un verbo dirigido a esa persona en la primera frase.",
  arranque: "Empieza por la promesa, no por el saludo ni por «y», «entonces» o «pues», y deja la primera oración en 18 palabras o menos.",
  ritmo: "Ajusta el largo para que dure de 6 a 14 segundos a tu ritmo de habla.",
};

const AYUDA = `gancho.mjs: puntúa el gancho de un video de YouTube en español (de 0 a 100) con seis señales.

Uso:
  node gancho.mjs (--texto "…" | --archivo <txt>) [--titulo "…"] [--ppm ${PPM}] [--lexico <json>] [--json]

  --texto     un gancho.
  --archivo   varios ganchos, cada uno en un bloque separado por una línea en blanco.
  --titulo    el título del video: avisa si la primera oración no lo retoma.
  --ppm       tu ritmo de habla en palabras por minuto (lo mide la skill cortes).
  --lexico    tu léxico personal (memoria/lexico.json); «pesos_gancho» reemplaza los pesos si suman 100.
  --json      imprime el resultado en JSON.

Señales (peso): concreto (22) · intriga (22) · tensión (18) · para ti (14) · arranque (14) · ritmo (10).
Veredicto: listo ≥ ${LISTO} · a pulir ${A_PULIR} a ${LISTO - 1} · rehacer < ${A_PULIR}. Un gancho que saluda primero o que
dura demasiado no puede quedar «listo» aunque sume.

Salida: 0 si algún gancho queda en «listo» o «a pulir» · 1 si todos quedan en «rehacer» · 2 error de uso.`;

/** Minúsculas y sin acentos (conserva la ñ), con la puntuación: así se prueban los patrones del léxico. */
function plano(t) {
  return String(t ?? "").toLowerCase().replace(/ñ/g, "\u0001").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\u0001/g, "ñ");
}

/** Cuántas veces aparece una expresión (ya normalizada) como palabras completas dentro del texto normalizado. */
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
const saturar = (n) => SATURACION[Math.max(0, Math.min(n, SATURACION.length - 1))];
const oracionesDe = (t) => String(t).split(/(?<=[.?!…])\s+/).map((x) => x.trim()).filter(Boolean);

function pesosDe(lexico, avisos) {
  const p = lexico?.pesos_gancho;
  if (!p) return { ...PESOS };
  const claves = Object.keys(PESOS);
  const ok = claves.every((k) => Number.isFinite(Number(p[k])) && Number(p[k]) >= 0);
  const suma = ok ? claves.reduce((s, k) => s + Number(p[k]), 0) : NaN;
  if (!ok || Math.abs(suma - 100) > 0.001) {
    avisos.push(`pesos_gancho de tu léxico se ignoró: debe traer ${claves.join(", ")} y sumar 100 (suma ${Number.isFinite(suma) ? suma : "inválida"})`);
    return { ...PESOS };
  }
  return Object.fromEntries(claves.map((k) => [k, Number(p[k])]));
}

/** Cifras del texto: números con dígitos, números en palabra, «%» y «$». */
function cifras(texto, norm, lexico) {
  const digitos = (String(texto).match(/\d+(?:[.,]\d+)?/g) || []).length;
  const enPalabra = contar(norm, lexico.numeros_palabra);
  const simbolos = (String(texto).match(/[%$]/g) || []).length;
  return digitos + enPalabra + simbolos;
}

/** Nombres propios: mayúscula que no abre oración (o los de tu léxico personal), como máximo MAX_NOMBRES. */
function nombresPropios(texto, lexico) {
  const n = new Set();
  for (const o of oracionesDe(texto)) {
    const ws = o.match(/[\p{L}\p{N}]+/gu) || [];
    ws.slice(1).forEach((w) => { if (/^\p{Lu}/u.test(w)) n.add(w); });
  }
  const norm = normalizar(texto);
  for (const p of lexico.nombres_propios || []) if (veces(norm, p)) n.add(p);
  return Math.min(n.size, MAX_NOMBRES);
}

/** Evalúa un gancho. Devuelve { total, veredicto, senales, puntos, tipo, mas_floja, consejo, segundos, … }. */
export function evaluarGancho(texto, { ppm = PPM, lexico, titulo } = {}) {
  const lex = lexico || cargarLexico();
  const avisos = [];
  const pesos = pesosDe(lex, avisos);
  const t = String(texto ?? "").trim();
  const norm = normalizar(t);
  const ws = palabras(t);
  const ors = oracionesDe(t);
  const primera = ors[0] || "";
  const nPrimera = palabras(primera).length;

  // concreto
  const aciertosConcreto = cifras(t, norm, lex) + nombresPropios(t, lex) + contar(norm, lex.unidades);
  const concreto = Math.max(0, saturar(aciertosConcreto) - RESTA_VAGA * contar(norm, lex.vagas));

  // intriga: expresiones + 1 si hay una pregunta; resta si después de la primera intriga aparece un cierre
  let primeraIntriga = Infinity;
  for (const e of lex.intriga || []) {
    const i = ` ${norm} `.indexOf(` ${normalizar(e)} `);
    if (i >= 0) primeraIntriga = Math.min(primeraIntriga, i);
  }
  const aciertosIntriga = contar(norm, lex.intriga) + (t.includes("?") ? 1 : 0);
  const conCierre = Number.isFinite(primeraIntriga) && (lex.cierres || []).some((c) => {
    const i = ` ${norm} `.indexOf(` ${normalizar(c)} `, primeraIntriga + 1);
    return i > primeraIntriga;
  });
  const intriga = Math.max(0, saturar(aciertosIntriga) - (conCierre ? RESTA_CIERRE : 0));

  // tension: expresiones + 1 si en la misma oración hay una cifra (lo que está en juego tiene tamaño)
  let aciertosTension = contar(norm, lex.tension);
  if (ors.some((o) => { const n = normalizar(o); return contar(n, lex.tension) > 0 && cifras(o, n, lex) > 0; })) aciertosTension++;
  const tension = saturar(aciertosTension);

  // para_ti
  const marcas = contar(norm, lex.segunda_persona);
  const primeras = ws.slice(0, VENTANA_PARA_TI).join(" ");
  const temprano = marcas > 0 && contar(primeras, lex.segunda_persona) > 0;
  const para_ti = Math.min(10, saturar(marcas) + (temprano ? 2 : 0));

  // arranque
  const inicio = ws.slice(0, VENTANA_APERTURA).join(" ");
  const saluda = (lex.aperturas_lentas || []).some((a) => veces(inicio, a) > 0);
  // Un gancho que abre colgado de algo anterior («y…», «entonces…», «pues…») tampoco arranca: quien llega no sabe a qué
  // se refiere. Cuenta igual que un saludo.
  const colgados = [...(lex.anaforas || []), ...(lex.muletillas || []).filter((m) => m.contexto === "inicio").map((m) => m.texto)];
  const colgado = colgados.some((a) => { const n = normalizar(a); return n && ` ${inicio} `.startsWith(` ${n} `); });
  const arranque = saluda || colgado || nPrimera > ORACION_LARGA ? 0 : nPrimera <= ORACION_CORTA ? 10 : 5;

  // ritmo
  const segundos = Math.round((ws.length / (ppm / 60)) * 10) / 10;
  const ritmo = segundos >= RITMO_IDEAL[0] && segundos <= RITMO_IDEAL[1] ? 10 : segundos >= RITMO_TOLERADO[0] && segundos <= RITMO_TOLERADO[1] ? 6 : 2;

  const senales = { concreto, intriga, tension, para_ti, arranque, ritmo };
  const puntos = Object.fromEntries(Object.entries(senales).map(([k, v]) => [k, Math.round(pesos[k] * v) / 10]));
  const total = Math.round(Object.values(puntos).reduce((s, x) => s + x, 0));
  const candado = arranque === 0 || ritmo === 2;
  let veredicto = total >= LISTO ? "listo" : total >= A_PULIR ? "a pulir" : "rehacer";
  if (candado && veredicto === "listo") {
    veredicto = "a pulir";
    avisos.push(arranque === 0 ? "candado: abre con saludo, colgado de algo anterior o con una oración muy larga, no puede quedar «listo»" : "candado: dura demasiado o muy poco, no puede quedar «listo»");
  }
  // La señal más floja es la que más puntos deja ir (peso × lo que le falta para 10): es la que más rinde arreglar.
  const mas_floja = Object.keys(senales).sort((a, b) => pesos[b] * (10 - senales[b]) - pesos[a] * (10 - senales[a]))[0];

  // tipo: el de tipos_gancho con más patrones cumplidos
  const p = plano(t);
  let tipo = "sin-tipo";
  let mejor = 0;
  for (const g of lex.tipos_gancho || []) {
    const n = (g.patrones || []).filter((re) => { try { return new RegExp(re, "u").test(p); } catch { return false; } }).length;
    if (n > mejor) { mejor = n; tipo = g.id; }
  }

  const r = { texto: t, total, veredicto, senales, puntos, tipo, mas_floja, consejo: CONSEJOS[mas_floja], segundos, palabras: ws.length, ppm, avisos };
  if (titulo) {
    const delTitulo = new Set(contenido(palabras(titulo), lex).map(raiz));
    const enPrimera = new Set(contenido(palabras(primera), lex).map(raiz));
    r.eco_titulo = [...delTitulo].filter((x) => enPrimera.has(x)).length;
    if (r.eco_titulo === 0) avisos.push("el gancho no retoma el título: quien dio clic no reconoce lo que vino a ver");
  }
  return r;
}

/** Varios ganchos separados por una línea en blanco. */
export function separarBloques(texto) {
  return String(texto ?? "").replace(/^﻿/, "").split(/\r?\n[ \t]*\r?\n/).map((b) => b.replace(/\s+/g, " ").trim()).filter(Boolean);
}

export function evaluarVarios(textos, opciones = {}) {
  const resultados = textos.map((t) => evaluarGancho(t, opciones));
  return { resultados, pasa: resultados.some((r) => r.veredicto !== "rehacer") };
}

function aTexto(r) {
  const l = [];
  r.resultados.forEach((g, i) => {
    l.push(`${i + 1}. [${g.veredicto}] ${g.total}/100 · tipo ${g.tipo} · ${g.segundos} s`);
    l.push(`   «${g.texto.length > 110 ? g.texto.slice(0, 107) + "…" : g.texto}»`);
    l.push(`   señales: ${Object.entries(g.senales).map(([k, v]) => `${k} ${v}`).join(" · ")}`);
    l.push(`   lo más flojo: ${g.mas_floja}. ${g.consejo}`);
    for (const a of g.avisos) l.push(`   aviso: ${a}`);
  });
  return l.join("\n");
}

const ESQUEMA = { "--texto": "texto", "--archivo": "texto", "--titulo": "texto", "--ppm": "numero", "--lexico": "texto", "--json": "bandera" };

export function principal(argv) {
  const { op, pos } = leerArgs(argv, ESQUEMA);
  if (op.ayuda) { process.stdout.write(AYUDA + "\n"); return 0; }
  if (pos.length) throw new ErrorDeUso(`argumento de más: ${pos[0]}`);
  if (!op.texto && !op.archivo) throw new ErrorDeUso("falta --texto o --archivo");
  if (op.texto && op.archivo) throw new ErrorDeUso("usa --texto o --archivo, no los dos");
  if (op.ppm !== undefined && !(op.ppm > 0)) throw new ErrorDeUso("--ppm necesita un número mayor que 0");
  let textos;
  if (op.archivo) {
    if (!fs.existsSync(op.archivo)) throw new ErrorDeDatos(`no encuentro el archivo: ${op.archivo}`);
    textos = separarBloques(fs.readFileSync(op.archivo, "utf8"));
    if (!textos.length) throw new ErrorDeDatos("el archivo no trae ganchos");
  } else textos = [op.texto];
  const r = evaluarVarios(textos, { ppm: op.ppm ?? PPM, lexico: cargarLexico(op.lexico), titulo: op.titulo });
  imprimir(r, { json: op.json, texto: aTexto });
  return r.pasa ? 0 : 1;
}

if (process.argv[1] && fs.realpathSync(path.resolve(process.argv[1])) === fs.realpathSync(fileURLToPath(import.meta.url))) correr(principal);
