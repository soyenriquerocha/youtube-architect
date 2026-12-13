#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// escaleta.mjs: revisa un guion de YouTube escrito en el formato de references/estructura.md. Cuenta las palabras de
// la columna «Dices», estima los segundos de cada sección a tu ritmo de habla y marca errores (lo que bloquea) y
// avisos (lo que conviene mirar). Sin red, sin dependencias.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cargarLexico, normalizar } from "./comun.mjs";

// Por qué 165 ppm: punto medio del habla conversacional en español; se reemplaza por el ritmo medido con `cortes`.
export const PPM = 165;
// Por qué 20 s: deja margen sobre el tope ideal de 14 s del gancho para la primera imagen o el primer plano.
export const GANCHO_MAX = 20;
// Por qué 90 s: un minuto y medio hablando de lo mismo sin puente es donde conviene revisar; se ajusta con la
// retención real de la persona.
export const BLOQUE_MAX = 90;
// Por qué 70 %: algunas frases de transición no necesitan plano propio, pero la mayoría sí.
export const MIN_FILAS_CON_IMAGEN = 0.7;
// Por qué ±15 %: el habla real varía más o menos eso frente a la estimación por número de palabras.
export const TOLERANCIA_DURACION = 0.15;

const AYUDA = `escaleta.mjs: revisa un guion en el formato «Dices | Se ve» y estima su duración.

Uso:
  node escaleta.mjs <guion.md> [--ppm ${PPM}] [--objetivo <min>] [--gancho-max ${GANCHO_MAX}] [--bloque-max ${BLOQUE_MAX}] [--lexico <json>] [--json]

  <guion.md>     el guion (secciones ## Gancho, ## Mapa, ## Bloque N · …, ## Remate, ## Salida).
  --ppm          tu ritmo de habla en palabras por minuto (si no, el del encabezado «Ritmo:» o ${PPM}).
  --objetivo     duración objetivo en minutos (si no, la del encabezado «Duración objetivo:»).
  --gancho-max   segundos máximos del gancho antes de avisar.
  --bloque-max   segundos máximos de un bloque antes de avisar.
  --lexico       tu léxico personal (memoria/lexico.json).
  --json         salida en JSON.

Errores (no pasa): falta Gancho, Remate o Salida; menos de 2 Bloques; un Bloque que no es el último sin «Puente:»;
una cifra de datos (porcentaje, dinero o número de 3 o más dígitos que no sea un año) sin [fuente: …], [dato propio]
ni [FALTA: …]; más de un pedido en la Salida.
Avisos: gancho o bloque largos, menos del 70 % de filas con «Se ve», duración fuera de ±15 % del objetivo, sin Mapa.

Salida: 0 sin errores · 1 hay errores o el archivo no se puede leer · 2 error de uso.`;

class ErrorUso extends Error {}
class ErrorDatos extends Error {}

const ESQUEMA = {
  "--ppm": "numero",
  "--objetivo": "numero",
  "--gancho-max": "numero",
  "--bloque-max": "numero",
  "--lexico": "texto",
  "--json": "bandera",
};

/** Lee los argumentos. Devuelve { op, pos }; las claves de op van sin guiones y en camelCase. */
export function leerArgumentos(argv) {
  const op = {};
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--help" || a === "-h") { op.ayuda = true; continue; }
    if (!a.startsWith("--")) { pos.push(a); continue; }
    const tipo = ESQUEMA[a];
    if (!tipo) throw new ErrorUso(`opción desconocida: ${a}`);
    const clave = a.slice(2).replace(/-(\w)/g, (_, l) => l.toUpperCase());
    if (tipo === "bandera") { op[clave] = true; continue; }
    const v = argv[++i];
    if (v === undefined || v.startsWith("--")) throw new ErrorUso(`a ${a} le falta su valor`);
    if (tipo === "numero") {
      const n = Number(String(v).replace(",", "."));
      if (!Number.isFinite(n) || n <= 0) throw new ErrorUso(`${a} necesita un número mayor que 0 (llegó «${v}»)`);
      op[clave] = n;
    } else op[clave] = v;
  }
  return { op, pos };
}

/** Quita las etiquetas entre corchetes: no se dicen en voz alta. */
const sinEtiquetas = (t) => t.replace(/\[[^\]]*\]/g, " ");
const cuentaPalabras = (t) => (sinEtiquetas(t).match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)?/gu) || []).length;

/** Separa las celdas de una fila de tabla Markdown. */
function celdas(linea) {
  let s = linea.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|")) s = s.slice(0, -1);
  return s.split("|").map((c) => c.trim());
}

/** Qué clase de sección es, por su título. */
function clase(titulo) {
  const n = normalizar(titulo);
  if (n.startsWith("gancho")) return "gancho";
  if (n.startsWith("mapa")) return "mapa";
  if (n.startsWith("bloque")) return "bloque";
  if (n.startsWith("remate")) return "remate";
  if (n.startsWith("salida")) return "salida";
  return "otra";
}

/** Convierte el texto del guion en encabezado y secciones con sus filas. */
export function leerGuion(texto) {
  const lineas = texto.replace(/^﻿/, "").split(/\r?\n/);
  const guion = { titulo: "", ppm: null, objetivo: null, secciones: [] };
  let actual = null;
  for (const linea of lineas) {
    const l = linea.trim();
    if (/^#\s+/.test(l) && !/^##/.test(l)) { guion.titulo = l.replace(/^#\s+/, ""); continue; }
    if (/^##\s+/.test(l)) {
      const titulo = l.replace(/^##\s+/, "");
      actual = { titulo, clase: clase(titulo), filas: [], puente: null };
      guion.secciones.push(actual);
      continue;
    }
    if (!actual) {
      const r = l.match(/ritmo:\s*(\d+(?:[.,]\d+)?)\s*ppm/i);
      if (r) guion.ppm = Number(r[1].replace(",", "."));
      const o = l.match(/duraci[oó]n objetivo:\s*(\d+(?:[.,]\d+)?)\s*min/i);
      if (o) guion.objetivo = Number(o[1].replace(",", "."));
      continue;
    }
    if (/^puente:/i.test(l)) { actual.puente = l.replace(/^puente:\s*/i, ""); continue; }
    if (l.startsWith("|")) {
      const c = celdas(l);
      if (c.every((x) => /^:?-{2,}:?$/.test(x) || x === "")) continue; // separador |---|---|
      if (normalizar(c[0]) === "dices") continue; // encabezado
      actual.filas.push({ dices: c[0] || "", seVe: (c[1] || "").trim() });
    }
  }
  return guion;
}

// Cifra de datos: porcentaje, dinero, o número de 3 o más dígitos (con o sin separador de miles). Un año (1900-2099)
// solo no cuenta: «en 2026» no es un dato que necesite fuente.
const RE_PORCENTAJE = /\d+(?:[.,]\d+)?\s*%|\d+(?:[.,]\d+)?\s+por\s*ciento/i;
const RE_DINERO = /[$€]\s?\d|\d[\d.,]*\s*(?:pesos|d[oó]lares|euros|usd|mxn|cop|ars|clp|soles)\b/i;
const RE_NUMEROS = /\d{1,3}(?:[.,]\d{3})+|\d{3,}/g;
const RE_ETIQUETA = /\[(?:fuente:|dato propio|falta:)/i;

/** ¿La fila trae una cifra de datos? */
export function tieneCifra(texto) {
  const t = sinEtiquetas(texto);
  if (RE_PORCENTAJE.test(t) || RE_DINERO.test(t)) return true;
  for (const m of t.match(RE_NUMEROS) || []) {
    const n = Number(m.replace(/[.,]/g, ""));
    const esAnio = /^\d{4}$/.test(m) && n >= 1900 && n <= 2099;
    if (!esAnio) return true;
  }
  return false;
}

/** Cuenta los pedidos (llamados a la acción) del léxico que aparecen en un texto. */
export function contarPedidos(texto, pedidos) {
  const t = ` ${normalizar(texto)} `;
  const hallados = [];
  for (const p of pedidos) {
    const n = normalizar(p);
    if (n && t.includes(` ${n} `)) hallados.push(p);
  }
  return hallados;
}

/** Revisa el guion. Devuelve { ok, errores, avisos, secciones, total_s, ... }. */
export function revisar(guion, opciones = {}) {
  const ppm = opciones.ppm || guion.ppm || PPM;
  const objetivoMin = opciones.objetivo || guion.objetivo || null;
  const ganchoMax = opciones.ganchoMax || GANCHO_MAX;
  const bloqueMax = opciones.bloqueMax || BLOQUE_MAX;
  const pedidos = opciones.pedidos || [];
  const errores = [];
  const avisos = [];
  const porSegundo = ppm / 60;

  const secciones = guion.secciones.map((s) => {
    const palabras = s.filas.reduce((acc, f) => acc + cuentaPalabras(f.dices), 0);
    return { titulo: s.titulo, clase: s.clase, filas: s.filas.length, palabras, segundos: Math.round((palabras / porSegundo) * 10) / 10, puente: s.puente };
  });

  const hay = (c) => guion.secciones.some((s) => s.clase === c);
  for (const c of ["gancho", "remate", "salida"]) {
    if (!hay(c)) errores.push({ id: "falta-seccion", seccion: c, mensaje: `falta la sección «${c[0].toUpperCase() + c.slice(1)}»` });
  }
  if (!hay("mapa")) avisos.push({ id: "sin-mapa", mensaje: "falta el Mapa: quien mira no sabe qué viene" });

  const bloques = guion.secciones.filter((s) => s.clase === "bloque");
  if (bloques.length < 2) errores.push({ id: "pocos-bloques", mensaje: `hay ${bloques.length} bloque(s); se necesitan 2 o más` });
  bloques.forEach((b, i) => {
    if (i < bloques.length - 1 && !b.puente) errores.push({ id: "sin-puente", seccion: b.titulo, mensaje: `«${b.titulo}» no tiene renglón «Puente:»` });
  });

  for (const s of guion.secciones) {
    s.filas.forEach((f, i) => {
      if (tieneCifra(f.dices) && !RE_ETIQUETA.test(f.dices) && !RE_ETIQUETA.test(f.seVe)) {
        errores.push({ id: "cifra-sin-etiqueta", seccion: s.titulo, fila: i + 1, texto: f.dices, mensaje: `«${s.titulo}», fila ${i + 1}: cifra sin [fuente: …], [dato propio] ni [FALTA: …]` });
      }
    });
  }

  const salida = guion.secciones.find((s) => s.clase === "salida");
  if (salida) {
    const hallados = contarPedidos(salida.filas.map((f) => f.dices).join(" "), pedidos);
    if (hallados.length > 1) errores.push({ id: "varios-pedidos", pedidos: hallados, mensaje: `la Salida pide ${hallados.length} cosas (${hallados.join(", ")}); deja una sola` });
  }

  for (const s of secciones) {
    if (s.clase === "gancho" && s.segundos > ganchoMax) avisos.push({ id: "gancho-largo", segundos: s.segundos, mensaje: `el Gancho dura ${s.segundos} s (más de ${ganchoMax})` });
    if (s.clase === "bloque" && s.segundos > bloqueMax) avisos.push({ id: "bloque-largo", seccion: s.titulo, segundos: s.segundos, mensaje: `«${s.titulo}» dura ${s.segundos} s (más de ${bloqueMax})` });
  }

  const filas = guion.secciones.flatMap((s) => s.filas);
  const conImagen = filas.filter((f) => f.seVe !== "").length;
  const proporcion = filas.length ? conImagen / filas.length : 0;
  if (filas.length && proporcion < MIN_FILAS_CON_IMAGEN) {
    avisos.push({ id: "poca-imagen", proporcion: Math.round(proporcion * 100), mensaje: `solo ${conImagen} de ${filas.length} filas dicen qué se ve (menos del ${MIN_FILAS_CON_IMAGEN * 100} %)` });
  }

  const total = Math.round(secciones.reduce((a, s) => a + s.segundos, 0) * 10) / 10;
  let desvio = null;
  if (objetivoMin) {
    const objetivo = objetivoMin * 60;
    desvio = Math.round(((total - objetivo) / objetivo) * 1000) / 10;
    if (Math.abs(total - objetivo) > objetivo * TOLERANCIA_DURACION) {
      avisos.push({ id: "duracion", total_s: total, objetivo_s: objetivo, mensaje: `dura unos ${total} s y el objetivo es ${objetivo} s (${desvio > 0 ? "+" : ""}${desvio} %)` });
    }
  }

  return { ok: errores.length === 0, titulo: guion.titulo, ppm, objetivo_min: objetivoMin, total_s: total, desvio_pct: desvio, filas_con_imagen_pct: Math.round(proporcion * 100), secciones, errores, avisos };
}

function aTexto(r) {
  const l = [`Guion: ${r.titulo || "(sin título)"} · ritmo ${r.ppm} ppm`];
  for (const s of r.secciones) l.push(`  ${s.titulo}: ${s.palabras} palabras · ${s.segundos} s`);
  l.push(`Total estimado: ${r.total_s} s${r.objetivo_min ? ` (objetivo ${r.objetivo_min} min)` : ""}`);
  if (r.errores.length) { l.push("Errores:"); for (const e of r.errores) l.push(`  - ${e.mensaje}`); }
  if (r.avisos.length) { l.push("Avisos:"); for (const a of r.avisos) l.push(`  - ${a.mensaje}`); }
  l.push(r.ok ? "Resultado: pasa." : "Resultado: no pasa.");
  return l.join("\n") + "\n";
}

export function principal(argv) {
  const { op, pos } = leerArgumentos(argv);
  if (op.ayuda) { process.stdout.write(AYUDA + "\n"); return 0; }
  if (pos.length !== 1) throw new ErrorUso("falta la ruta del guion (un solo archivo)");
  if (!fs.existsSync(pos[0])) throw new ErrorDatos(`no encuentro el guion: ${pos[0]}`);
  const guion = leerGuion(fs.readFileSync(pos[0], "utf8"));
  if (!guion.secciones.length) throw new ErrorDatos("el archivo no tiene secciones «## …»: revisa el formato de references/estructura.md");
  const lexico = cargarLexico(op.lexico);
  const r = revisar(guion, { ...op, pedidos: lexico.pedidos || [] });
  process.stdout.write(op.json ? JSON.stringify(r, null, 2) + "\n" : aTexto(r));
  return r.ok ? 0 : 1;
}

const esUso = (e) => e instanceof ErrorUso || e?.name === "ErrorDeUso" || e?.constructor?.name === "ErrorDeUso";

if (process.argv[1] && fs.realpathSync(path.resolve(process.argv[1])) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  try {
    process.exitCode = principal(process.argv.slice(2));
  } catch (e) {
    if (esUso(e)) { process.stderr.write(`Error de uso: ${e.message}\nPrueba con --help.\n`); process.exitCode = 2; }
    else { process.stderr.write(`No se pudo revisar: ${e.message}\n`); process.exitCode = 1; }
  }
}
