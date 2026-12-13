#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// descripcion.mjs: revisa la descripción, las etiquetas y los hashtags de un video de YouTube. Primero las reglas de
// la plataforma (errores) y luego revisiones nuestras (cobertura de las búsquedas objetivo, arranque, relleno).
// Solo librería estándar de Node >= 20 más la copia local de comun.mjs.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cargarLexico, contenido, palabras, raiz, normalizar, deTiempo, validarCapitulos, ErrorDeUso, ErrorDeDatos } from "./comun.mjs";

const AYUDA = `descripcion.mjs: revisa descripción, etiquetas y hashtags de un video de YouTube.

Uso:
  node descripcion.mjs --titulo "…" --descripcion <txt> [--etiquetas <txt>] [--busquedas <txt>]
                       [--visible 140] [--duracion <mm:ss>] [--lexico <json>] [--json]

Reglas de YouTube (error, sale 1):
  título de más de 100 caracteres · descripción de más de 5 000 · «<» o «>» en la descripción ·
  etiquetas que suman más de 500 caracteres · más de 60 hashtags · capítulos que no cumplen las reglas.
Revisiones nuestras:
  cobertura   la búsqueda principal (primer renglón de --busquedas) necesita 2 de cada 3 palabras de contenido
              entre el título y la zona visible (error); las demás, en cualquier parte (aviso).
  arranque    la zona visible no abre con un enlace ni con un saludo (aviso).
  relleno     una palabra de contenido más de 4 veces en la zona visible (aviso).
  etiquetas   de 5 a 12, ninguna igual al título (aviso).
  hashtags    más de 3 es aviso.

Archivos: etiquetas y búsquedas, uno por renglón. --visible: caracteres que se leen antes de «…más».
Salida: 0 pasa (puede traer avisos) · 1 hay errores · 2 error de uso.
`;

// Límites de YouTube (ayuda oficial; ver references/limites.md). No son nuestros: si YouTube los cambia, se cambian.
export const MAX_TITULO = 100;
export const MAX_DESCRIPCION = 5000;
export const MAX_ETIQUETAS_CARACTERES = 500;
// Con más de 60 hashtags YouTube ignora todos los del video.
export const MAX_HASHTAGS = 60;

// Valores de partida nuestros, cada uno con su porqué:
// 140 caracteres: zona visible conservadora antes de «…más»; cambia por aparato, por eso es opción.
export const VISIBLE = 140;
// 2 de cada 3 palabras de la búsqueda principal: deja usar sinónimos sin obligar a calcar la búsqueda.
export const COBERTURA_PRINCIPAL = 2 / 3;
// Más de 4 veces la misma palabra en la zona visible ya suena a lista de palabras, no a una frase.
export const MAX_REPETICION = 4;
// 5 a 12 etiquetas: cubren variantes y errores de escritura comunes sin diluir el tema.
export const MIN_ETIQUETAS = 5;
export const MAX_ETIQUETAS = 12;
// YouTube muestra los 3 primeros hashtags sobre el título; los demás casi nadie los ve.
export const HASHTAGS_VISIBLES = 3;

const RE_ENLACE = /^\s*(https?:\/\/|www\.)/i;
const RE_HASHTAG = /(^|\s)#([\p{L}\p{N}_]+)/gu;
const RE_CAPITULO = /^\s*((?:\d{1,2}:)?\d{1,2}:\d{2})\s+[-–—·]?\s*(.+)$/;

const lineas = (t) => String(t ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
const raices = (t, lex) => new Set(contenido(palabras(t), lex).map(raiz));
const redondear = (x) => Math.round(x * 100) / 100;

// Fracción de las raíces de la búsqueda que aparecen en un conjunto de raíces.
function fraccion(busqueda, conjunto) {
  if (!busqueda.size) return 0;
  let n = 0;
  for (const r of busqueda) if (conjunto.has(r)) n++;
  return redondear(n / busqueda.size);
}

export function capitulosDe(texto) {
  const lista = [];
  for (const l of lineas(texto)) {
    const m = l.match(RE_CAPITULO);
    if (m) lista.push({ tiempo: m[1], inicio: deTiempo(m[1]), nombre: m[2].trim() });
  }
  return lista;
}

export function revisar({ titulo, descripcion, etiquetas = [], busquedas = [], visible = VISIBLE, duracion = null, lexico }) {
  const lex = lexico ?? cargarLexico();
  const errores = [];
  const avisos = [];
  const t = String(titulo ?? "");
  const d = String(descripcion ?? "");

  // Reglas de YouTube
  if ([...t].length > MAX_TITULO) errores.push(`el título tiene ${[...t].length} caracteres (YouTube admite ${MAX_TITULO})`);
  if ([...d].length > MAX_DESCRIPCION) errores.push(`la descripción tiene ${[...d].length} caracteres (YouTube admite ${MAX_DESCRIPCION})`);
  if (/[<>]/.test(d)) errores.push("la descripción tiene «<» o «>»: YouTube no los acepta");
  const sumaEtiquetas = etiquetas.reduce((s, e) => s + [...e].length, 0) + Math.max(0, etiquetas.length - 1);
  if (sumaEtiquetas > MAX_ETIQUETAS_CARACTERES) errores.push(`las etiquetas suman ${sumaEtiquetas} caracteres (YouTube admite ${MAX_ETIQUETAS_CARACTERES})`);
  const hashtags = [...d.matchAll(RE_HASHTAG)].map((m) => "#" + m[2]);
  if (hashtags.length > MAX_HASHTAGS) errores.push(`hay ${hashtags.length} hashtags: con más de ${MAX_HASHTAGS} YouTube los ignora todos`);
  else if (hashtags.length > HASHTAGS_VISIBLES) avisos.push(`hay ${hashtags.length} hashtags; solo los ${HASHTAGS_VISIBLES} primeros se muestran sobre el título`);

  const capitulos = capitulosDe(d);
  let capitulosOk = null;
  if (capitulos.length >= 2) {
    const v = validarCapitulos(capitulos, duracion ? { duracion } : {});
    capitulosOk = v.ok;
    for (const e of v.errores || []) errores.push(`capítulos: ${typeof e === "string" ? e : e.mensaje ?? JSON.stringify(e)}`);
  }

  // Zona visible y resto
  const zona = [...d].slice(0, visible).join("");
  const resto = [...d].slice(visible).join("");
  const rTitulo = raices(t, lex);
  const rZona = raices(zona, lex);
  const rResto = raices(resto, lex);
  const rEtiquetas = raices(etiquetas.join(" "), lex);
  const rArriba = new Set([...rTitulo, ...rZona]);
  const rTodo = new Set([...rArriba, ...rResto, ...rEtiquetas]);

  const cobertura = busquedas.map((b, i) => {
    const rb = raices(b, lex);
    const c = {
      busqueda: b,
      principal: i === 0,
      palabras: [...rb],
      titulo: fraccion(rb, rTitulo),
      visible: fraccion(rb, rZona),
      resto: fraccion(rb, rResto),
      etiquetas: fraccion(rb, rEtiquetas),
      arriba: fraccion(rb, rArriba),
      total: fraccion(rb, rTodo),
    };
    if (!rb.size) avisos.push(`la búsqueda «${b}» no tiene palabras de contenido`);
    else if (i === 0 && c.arriba < COBERTURA_PRINCIPAL - 1e-9) {
      errores.push(`la búsqueda principal «${b}» solo tiene ${Math.round(c.arriba * 100)} % de sus palabras entre el título y los primeros ${visible} caracteres (pide 2 de cada 3)`);
    } else if (i > 0 && c.total === 0) avisos.push(`la búsqueda «${b}» no aparece en ninguna parte`);
    return c;
  });

  // Arranque
  const zonaNorm = normalizar(zona);
  const apertura = (lex.aperturas_lentas || []).find((a) => {
    const n = normalizar(a);
    return n && (zonaNorm === n || zonaNorm.startsWith(n + " "));
  });
  if (RE_ENLACE.test(zona)) avisos.push("la descripción abre con un enlace: la primera línea es para quien lee");
  else if (apertura) avisos.push(`la descripción abre con «${apertura}»: mejor abrir con la promesa`);

  // Relleno
  const cuenta = new Map();
  for (const p of contenido(palabras(zona), lex)) {
    const r = raiz(p);
    cuenta.set(r, (cuenta.get(r) || 0) + 1);
  }
  for (const [r, n] of cuenta) if (n > MAX_REPETICION) avisos.push(`«${r}» aparece ${n} veces en la zona visible: parece lista de palabras`);

  // Etiquetas
  if (etiquetas.length && etiquetas.length < MIN_ETIQUETAS) avisos.push(`hay ${etiquetas.length} etiquetas; con ${MIN_ETIQUETAS} a ${MAX_ETIQUETAS} cubres variantes`);
  if (etiquetas.length > MAX_ETIQUETAS) avisos.push(`hay ${etiquetas.length} etiquetas; más de ${MAX_ETIQUETAS} diluyen el tema`);
  const tNorm = normalizar(t);
  for (const e of etiquetas) if (tNorm && normalizar(e) === tNorm) avisos.push(`la etiqueta «${e}» es igual al título: no suma`);

  return {
    pasa: errores.length === 0,
    caracteres: { titulo: [...t].length, descripcion: [...d].length, etiquetas: sumaEtiquetas },
    visible: zona,
    hashtags,
    capitulos: { cantidad: capitulos.length, ok: capitulosOk },
    cobertura,
    errores,
    avisos,
  };
}

export function texto(r) {
  const l = [r.pasa ? "Pasa." : "No pasa."];
  l.push(`Caracteres: título ${r.caracteres.titulo} · descripción ${r.caracteres.descripcion} · etiquetas ${r.caracteres.etiquetas}`);
  for (const c of r.cobertura) {
    l.push(`${c.principal ? "Principal" : "Búsqueda"} «${c.busqueda}»: título ${c.titulo} · visible ${c.visible} · resto ${c.resto} · etiquetas ${c.etiquetas}`);
  }
  for (const e of r.errores) l.push(`Error: ${e}`);
  for (const a of r.avisos) l.push(`Aviso: ${a}`);
  return l.join("\n") + "\n";
}

export function leerArgs(argv) {
  const op = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const sig = () => {
      const v = argv[++i];
      if (v === undefined || (v.startsWith("--") && a !== "--titulo")) throw new ErrorDeUso(`a ${a} le falta su valor`);
      return v;
    };
    if (a === "--help" || a === "-h") op.ayuda = true;
    else if (a === "--json") op.json = true;
    else if (a === "--titulo") op.titulo = sig();
    else if (a === "--descripcion") op.descripcion = sig();
    else if (a === "--etiquetas") op.etiquetas = sig();
    else if (a === "--busquedas") op.busquedas = sig();
    else if (a === "--lexico") op.lexico = sig();
    else if (a === "--duracion") op.duracion = deTiempo(sig());
    else if (a === "--visible") {
      op.visible = Number(sig());
      if (!Number.isInteger(op.visible) || op.visible <= 0) throw new ErrorDeUso("--visible necesita un número entero mayor que 0");
    } else throw new ErrorDeUso(`opción desconocida: ${a}`);
  }
  if (op.ayuda) return op;
  if (op.titulo === undefined) throw new ErrorDeUso("falta --titulo");
  if (!op.descripcion) throw new ErrorDeUso("falta --descripcion (archivo de texto)");
  return op;
}

function leer(ruta, que) {
  try {
    return fs.readFileSync(path.resolve(ruta), "utf8");
  } catch (e) {
    throw new ErrorDeDatos(`no pude leer ${que} ${ruta}: ${e.code === "ENOENT" ? "no existe" : e.message}`);
  }
}

export function principal(argv = process.argv.slice(2)) {
  try {
    const op = leerArgs(argv);
    if (op.ayuda) {
      process.stdout.write(AYUDA);
      return 0;
    }
    const r = revisar({
      titulo: op.titulo,
      descripcion: leer(op.descripcion, "la descripción"),
      etiquetas: op.etiquetas ? lineas(leer(op.etiquetas, "las etiquetas")) : [],
      busquedas: op.busquedas ? lineas(leer(op.busquedas, "las búsquedas")) : [],
      visible: op.visible ?? VISIBLE,
      duracion: op.duracion ?? null,
      lexico: cargarLexico(op.lexico),
    });
    process.stdout.write(op.json ? JSON.stringify(r, null, 2) + "\n" : texto(r));
    return r.pasa ? 0 : 1;
  } catch (e) {
    if (e instanceof ErrorDeUso) {
      process.stderr.write(`Error de uso: ${e.message}\nMira: node descripcion.mjs --help\n`);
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
  process.exitCode = principal();
}
