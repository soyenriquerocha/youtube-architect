#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// capitulos.mjs: propone dónde poner los capítulos de un video a partir de su transcripción con tiempos (cambio de
// vocabulario + frases de transición + pausas) y valida una lista de capítulos contra las reglas de YouTube y las
// nuestras. Subcomandos: proponer, validar. Sin red, sin dependencias.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { leerTranscripcion, oraciones, cargarLexico, normalizar, palabras, contenido, raiz, coseno, aTiempo, deTiempo, validarCapitulos } from "./comun.mjs";

// Por qué 45 s: a ritmo normal son unas 120 palabras, suficiente para que el vocabulario de un tema se repita. Va en
// segundos y no en segmentos porque los segmentos de Whisper miden desde 1 hasta 30 s.
export const VENTANA = 45;
// Por qué 40 s: un capítulo más corto casi nunca es un tema propio (el mínimo de 10 s es de YouTube y se valida
// aparte en «validar»).
export const MINIMO = 40;
// Pesos del puntaje. Por qué 0.55 / 0.25 / 0.20: el cambio de vocabulario es la señal principal, la frase de
// transición la confirma y la pausa sola engaña (también hay pausas dentro de un tema).
export const PESOS = { profundidad: 0.55, marcador: 0.25, pausa: 0.2 };
// Por qué 2 s: una pausa más larga ya no dice más; así una pausa de 10 s (un corte de cámara) no domina el puntaje.
export const PAUSA_TOPE = 2;
// Por qué 2.5 min por capítulo: da entre 4 y 8 en videos de 10 a 20 minutos. Entre 3 (mínimo de YouTube) y 12 (más
// ya no se leen en la descripción).
export const MINUTOS_POR_CAPITULO = 2.5;
export const CAPITULOS_MIN = 3;
export const CAPITULOS_MAX = 12;
// Por qué 2 minutos: con menos, 3 capítulos de 40 s no caben y el video no los necesita.
export const DURACION_MIN = 120;
// Por qué 4 palabras: una frase de transición («ahora vamos con…») abre la oración; más adentro ya es otra cosa.
export const PALABRAS_MARCADOR = 4;
// Nombre: de 2 a 6 palabras y 32 caracteres para que no se corte en la barra del reproductor del teléfono.
export const NOMBRE_MIN_PALABRAS = 2;
export const NOMBRE_MAX_PALABRAS = 6;
export const NOMBRE_MAX_CARACTERES = 32;
// Por qué 0.6: dos nombres seguidos que comparten más de la mitad de sus palabras de contenido son casi el mismo tema.
export const SIMILITUD_FUNDIR = 0.6;
// Cuántas palabras clave por capítulo: 4 bastan para nombrarlo sin leer todo el tramo.
export const PALABRAS_CLAVE = 4;

const AYUDA = `capitulos.mjs: propone y valida capítulos de YouTube.

Uso:
  node capitulos.mjs proponer <transcripción> [--cuantos N] [--ventana ${VENTANA}] [--minimo ${MINIMO}] [--lexico <json>] [--json]
  node capitulos.mjs validar <capitulos.txt> [--duracion <mm:ss>] [--json]

proponer  Busca dónde cambia el tema: compara el vocabulario de los --ventana segundos de antes y de después de
          cada oración, suma si la oración abre con una frase de transición y si hay pausa antes.
          Puntaje = 0.55 × profundidad + 0.25 × marcador + 0.20 × pausa. Cuántos: --cuantos, o uno cada 2.5 min
          (entre 3 y 12). Dos capítulos quedan a --minimo segundos o más. 0:00 siempre entra.
validar   Revisa un archivo con un capítulo por renglón («0:00 Nombre»). Reglas de YouTube (errores): empieza en
          0:00, 3 o más, tiempos crecientes, cada uno de 10 s o más, el último antes del final. Nuestras (avisos):
          nombre de 2 a 6 palabras y 32 caracteres o menos, dos nombres seguidos casi iguales («¿fundir?»).

Salida proponer: 0 bien · 1 video de menos de 2 min o sin 3 capítulos posibles · 2 error de uso.
Salida validar:  0 pasa · 1 no pasa · 2 error de uso.`;

class ErrorUso extends Error {}
class ErrorDatos extends Error {}

const ESQUEMAS = {
  proponer: { "--cuantos": "numero", "--ventana": "numero", "--minimo": "numero", "--lexico": "texto", "--json": "bandera" },
  validar: { "--duracion": "texto", "--json": "bandera" },
};

export function leerArgumentos(argv) {
  const op = {};
  const pos = [];
  if (argv.includes("--help") || argv.includes("-h")) return { op: { ayuda: true }, pos };
  const sub = argv[0];
  if (!sub) throw new ErrorUso("falta el subcomando: proponer o validar");
  const esquema = ESQUEMAS[sub];
  if (!esquema) throw new ErrorUso(`subcomando desconocido: ${sub} (usa proponer o validar)`);
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) { pos.push(a); continue; }
    const tipo = esquema[a];
    if (!tipo) throw new ErrorUso(`opción desconocida para ${sub}: ${a}`);
    const clave = a.slice(2);
    if (tipo === "bandera") { op[clave] = true; continue; }
    const v = argv[++i];
    if (v === undefined || v.startsWith("--")) throw new ErrorUso(`a ${a} le falta su valor`);
    if (tipo === "numero") {
      const n = Number(String(v).replace(",", "."));
      if (!Number.isFinite(n) || n <= 0) throw new ErrorUso(`${a} necesita un número mayor que 0 (llegó «${v}»)`);
      op[clave] = n;
    } else op[clave] = v;
  }
  if (pos.length !== 1) throw new ErrorUso(`${sub} necesita una sola ruta de archivo`);
  return { op: { ...op, sub }, pos };
}

const r2 = (x) => Math.round(x * 100) / 100;
const limitar = (x, a, b) => Math.min(b, Math.max(a, x));

function bolsa(textos, lexico) {
  const m = new Map();
  for (const t of textos) for (const w of contenido(palabras(t), lexico)) {
    const r = raiz(w);
    m.set(r, (m.get(r) || 0) + 1);
  }
  return m;
}

/** ¿La oración abre con una frase de transición del léxico? */
export function tieneMarcador(texto, transiciones) {
  const inicio = palabras(texto).slice(0, PALABRAS_MARCADOR).join(" ");
  const t = ` ${inicio} `;
  return transiciones.some((x) => {
    const n = normalizar(x);
    return n && t.includes(` ${n} `);
  });
}

/** Calcula el puntaje de cada inicio de oración. */
export function puntuar(lista, opciones = {}) {
  const ventana = opciones.ventana || VENTANA;
  const lexico = opciones.lexico || {};
  const transiciones = lexico.transiciones || [];
  const cand = lista.map((o, i) => {
    const antes = lista.filter((x, k) => k < i && x.fin > o.ini - ventana).map((x) => x.texto);
    const despues = lista.filter((x, k) => k >= i && x.ini < o.ini + ventana).map((x) => x.texto);
    const pausaPrevia = i > 0 ? Math.max(0, o.ini - lista[i - 1].fin) : 0;
    return { i, inicio: o.ini, parecido: coseno(bolsa(antes, lexico), bolsa(despues, lexico)), pausaPrevia, marcador: tieneMarcador(o.texto, transiciones) ? 1 : 0 };
  });
  // Profundidad del valle: se sube hacia cada lado mientras el parecido crezca y se toma el pico.
  const s = cand.map((c) => c.parecido);
  const crudas = s.map((v, i) => {
    let l = i;
    while (l > 0 && s[l - 1] >= s[l]) l--;
    let r = i;
    while (r < s.length - 1 && s[r + 1] >= s[r]) r++;
    return s[l] - v + (s[r] - v);
  });
  const max = Math.max(0, ...crudas) || 1;
  return cand.map((c, k) => {
    const profundidad = crudas[k] / max;
    const pausa = Math.min(c.pausaPrevia, PAUSA_TOPE) / PAUSA_TOPE;
    const puntaje = PESOS.profundidad * profundidad + PESOS.marcador * c.marcador + PESOS.pausa * pausa;
    return { ...c, profundidad: r2(profundidad), pausa: r2(pausa), parecido: r2(c.parecido), puntaje: r2(puntaje) };
  });
}

/** Propone capítulos sobre una transcripción ya leída. */
export function proponer(transcripcion, opciones = {}) {
  const minimo = opciones.minimo || MINIMO;
  const lexico = opciones.lexico || {};
  const segs = transcripcion.segmentos;
  const duracion = Math.max(transcripcion.duracion || 0, segs.length ? segs[segs.length - 1].fin : 0);
  if (duracion < DURACION_MIN) return { ok: false, motivo: "muy corto para capítulos", duracion: r2(duracion), capitulos: [] };
  const lista = oraciones(segs);
  const cuantos = opciones.cuantos ? Math.round(opciones.cuantos) : limitar(Math.round(duracion / 60 / MINUTOS_POR_CAPITULO), CAPITULOS_MIN, CAPITULOS_MAX);
  const puntos = puntuar(lista, opciones);
  // Se descartan los candidatos pegados al inicio o al final: un capítulo de menos de --minimo s casi nunca es un tema.
  let libres = puntos.filter((c) => c.inicio >= minimo && duracion - c.inicio >= minimo);
  const elegidos = [];
  while (elegidos.length < cuantos - 1 && libres.length) {
    libres.sort((a, b) => b.puntaje - a.puntaje || a.inicio - b.inicio);
    const mejor = libres[0];
    elegidos.push(mejor);
    libres = libres.filter((c) => Math.abs(c.inicio - mejor.inicio) >= minimo);
  }
  const marcas = [{ i: 0, inicio: 0, puntaje: null }, ...elegidos.sort((a, b) => a.inicio - b.inicio)];
  const capitulos = marcas.map((m, k) => {
    const desde = m.inicio;
    const hasta = k + 1 < marcas.length ? marcas[k + 1].inicio : duracion;
    const tocan = segs.filter((s) => s.fin > desde && s.ini < hasta).map((s) => s.texto);
    const frec = [...bolsa(tocan, lexico).entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const primeras = lista.filter((o) => o.ini >= desde - 0.01 && o.ini < hasta).slice(0, 2).map((o) => o.texto.trim());
    return { inicio: r2(desde), tiempo: aTiempo(Math.floor(desde), { horas: duracion >= 3600 }), puntaje: m.puntaje, palabras_clave: frec.slice(0, PALABRAS_CLAVE).map(([w]) => w), texto_inicio: primeras.join(" ") };
  });
  const ok = capitulos.length >= CAPITULOS_MIN;
  return { ok, motivo: ok ? null : "no hay 3 capítulos posibles: muy corto para capítulos", duracion: r2(duracion), cuantos, capitulos };
}

/** Lee un archivo de capítulos («0:00 Nombre» por renglón). */
export function leerCapitulos(texto) {
  const lista = [];
  const errores = [];
  texto.replace(/^﻿/, "").split(/\r?\n/).forEach((linea, n) => {
    const l = linea.trim();
    if (!l) return;
    const m = l.match(/^(\d{1,2}:\d{2}(?::\d{2})?)\s*[-–—·:]?\s+(.+)$/);
    if (!m) { errores.push({ id: "formato", renglon: n + 1, mensaje: `renglón ${n + 1}: no empieza con un tiempo M:SS o H:MM:SS («${l}»)` }); return; }
    lista.push({ tiempo: m[1], inicio: deTiempo(m[1]), nombre: m[2].trim(), renglon: n + 1 });
  });
  return { lista, errores };
}

const raicesNombre = (t, lexico) => new Set(contenido(palabras(t), lexico).map(raiz));
function parecidoNombres(a, b, lexico) {
  const x = raicesNombre(a, lexico);
  const y = raicesNombre(b, lexico);
  if (!x.size || !y.size) return 0;
  let c = 0;
  for (const w of x) if (y.has(w)) c++;
  return c / Math.min(x.size, y.size);
}

/** Valida la lista: reglas de YouTube (errores) y las nuestras (avisos). */
export function validar(texto, opciones = {}) {
  const lexico = opciones.lexico || {};
  const { lista, errores } = leerCapitulos(texto);
  const duracion = opciones.duracion ?? null;
  const yt = validarCapitulos(lista, duracion ? { duracion } : {});
  for (const e of yt.errores || []) errores.push(typeof e === "string" ? { id: "youtube", mensaje: e } : e);
  const avisos = [];
  lista.forEach((c, k) => {
    const n = palabras(c.nombre).length;
    if (n < NOMBRE_MIN_PALABRAS || n > NOMBRE_MAX_PALABRAS) avisos.push({ id: "nombre-palabras", capitulo: c.tiempo, mensaje: `«${c.nombre}» tiene ${n} palabra(s); mejor de ${NOMBRE_MIN_PALABRAS} a ${NOMBRE_MAX_PALABRAS}` });
    if ([...c.nombre].length > NOMBRE_MAX_CARACTERES) avisos.push({ id: "nombre-largo", capitulo: c.tiempo, mensaje: `«${c.nombre}» pasa de ${NOMBRE_MAX_CARACTERES} caracteres y se puede cortar en el teléfono` });
    if (k > 0 && parecidoNombres(lista[k - 1].nombre, c.nombre, lexico) >= SIMILITUD_FUNDIR) avisos.push({ id: "fundir", capitulo: c.tiempo, mensaje: `«${lista[k - 1].nombre}» y «${c.nombre}» se parecen mucho: ¿fundir?` });
  });
  return { ok: errores.length === 0, capitulos: lista.map(({ renglon, ...c }) => c), errores, avisos };
}

function textoProponer(r) {
  if (!r.ok) return `No hay propuesta: ${r.motivo} (dura ${r.duracion} s).\n`;
  const l = [`Propuesta de ${r.capitulos.length} capítulos (video de ${aTiempo(Math.round(r.duracion))}):`];
  for (const c of r.capitulos) l.push(`  ${c.tiempo}  [${c.puntaje ?? "inicio"}] ${c.palabras_clave.join(", ")} · «${c.texto_inicio.slice(0, 80)}»`);
  l.push("Ahora ponle nombre a cada uno y valida con: capitulos.mjs validar capitulos.txt");
  return l.join("\n") + "\n";
}

function textoValidar(r) {
  const l = [];
  for (const c of r.capitulos) l.push(`${c.tiempo} ${c.nombre}`);
  if (r.errores.length) { l.push("", "Errores (reglas de YouTube o formato):"); for (const e of r.errores) l.push(`  - ${e.mensaje}`); }
  if (r.avisos.length) { l.push("", "Avisos:"); for (const a of r.avisos) l.push(`  - ${a.mensaje}`); }
  l.push("", r.ok ? "Resultado: pasa. Ya puedes pegarlos en la descripción." : "Resultado: no pasa.");
  return l.join("\n") + "\n";
}

export function principal(argv) {
  const { op, pos } = leerArgumentos(argv);
  if (op.ayuda) { process.stdout.write(AYUDA + "\n"); return 0; }
  if (!fs.existsSync(pos[0])) throw new ErrorDatos(`no encuentro el archivo: ${pos[0]}`);
  if (op.sub === "proponer") {
    const t = leerTranscripcion(pos[0]);
    const r = proponer(t, { ...op, lexico: cargarLexico(op.lexico) });
    process.stdout.write(op.json ? JSON.stringify(r, null, 2) + "\n" : textoProponer(r));
    return r.ok ? 0 : 1;
  }
  const duracion = op.duracion ? deTiempo(op.duracion) : null;
  const r = validar(fs.readFileSync(pos[0], "utf8"), { duracion, lexico: cargarLexico() });
  process.stdout.write(op.json ? JSON.stringify(r, null, 2) + "\n" : textoValidar(r));
  return r.ok ? 0 : 1;
}

const esUso = (e) => e instanceof ErrorUso || e?.name === "ErrorDeUso" || e?.constructor?.name === "ErrorDeUso";

if (process.argv[1] && fs.realpathSync(path.resolve(process.argv[1])) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  try {
    process.exitCode = principal(process.argv.slice(2));
  } catch (e) {
    if (esUso(e)) { process.stderr.write(`Error de uso: ${e.message}\nPrueba con --help.\n`); process.exitCode = 2; }
    else { process.stderr.write(`No se pudo: ${e.message}\n`); process.exitCode = 1; }
  }
}
