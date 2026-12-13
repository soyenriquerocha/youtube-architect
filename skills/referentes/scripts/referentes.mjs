#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// referentes.mjs: trae los videos públicos de canales de referencia con la YouTube Data API v3 y la llave de la
// persona (nunca scraping ni descargadores) y encuentra los que rindieron muy por encima de la mediana de su propio
// canal. Subcomandos: llave, traer, analizar. Solo `traer` usa la red, y respeta --offline y ARQ_SIN_RED=1.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { leerLlave, traerCanal, mediana, hoy, cargarLexico } from "./comun.mjs";
import * as moduloTitulo from "./titulo.mjs";

// Unidades de cuota por canal: channels + playlistItems + videos, 1 unidad cada una (tabla de cuota de Google).
export const UNIDADES_POR_CANAL = 3;
// Por qué 60: son 20 canales; así un descuido no se come la cuota diaria gratuita (10 000 unidades al escribir esto).
export const TOPE_UNIDADES = 60;
// Por qué 40 videos: caben en una sola página de la API (máximo 50) y cubren varios meses de un canal semanal.
export const POR_CANAL = 40;
// Por qué 2.5 veces la mediana: por debajo de eso un canal chico varía solo por tema o por día de publicación.
export const MINIMO_EMPUJE = 2.5;
// Por qué 10 días: un video recién subido todavía está juntando vistas y no es comparable con los demás.
export const MADUREZ_DIAS = 10;
// Por qué 8 videos: con menos, un solo video mueve la mediana del canal.
export const MIN_VIDEOS = 8;
// Por qué 15: caben en una pantalla.
export const TOP = 15;
// La API no dice si un video es Short: 60 s o menos es «corto»; de 61 a 180 s, «quiza-corto» (YouTube acepta Shorts
// de hasta 3 minutos). Se excluyen por defecto porque sus vistas no se comparan con las de un video largo.
export const CORTO_HASTA = 60;
export const QUIZA_CORTO_HASTA = 180;
// Por qué 30 días: las políticas de YouTube para desarrolladores piden no guardar datos de la API más tiempo sin
// volver a consultarlos.
export const CADUCA_DIAS = 30;
// Por qué 10: con menos videos en un grupo, un porcentaje engaña («50 %» de 2 videos es 1); se dan conteos.
export const MIN_PARA_PORCENTAJE = 10;
// Cubos de duración en minutos: video corto, estándar hablado, largo con capítulos y muy largo.
export const CUBOS = [
  { hasta: 5 * 60, nombre: "<5" },
  { hasta: 10 * 60, nombre: "5-10" },
  { hasta: 20 * 60, nombre: "10-20" },
  { hasta: Infinity, nombre: ">20" },
];
const LLAVE = "YOUTUBE_API_KEY";

const AYUDA = `referentes.mjs: analiza canales de referencia con la YouTube Data API v3 y tu propia llave.

Uso:
  node referentes.mjs llave
  node referentes.mjs traer --canales <@a,@b|archivo> [--por-canal ${POR_CANAL}] [--tope-unidades ${TOPE_UNIDADES}] [--propio] [--salida <dir>] [--offline] [--json]
  node referentes.mjs analizar --datos <datos.json> [--minimo ${MINIMO_EMPUJE}] [--madurez ${MADUREZ_DIAS}] [--min-videos ${MIN_VIDEOS}] [--cortos excluir|incluir|solo] [--top ${TOP}] [--json]

llave     Dice si la llave ${LLAVE} está en el entorno o en el .env de esta carpeta. Nunca imprime el valor.
traer     Por canal, 3 llamadas de 1 unidad (channels, playlistItems, videos). Antes de llamar revisa que no pase
          de --tope-unidades. Escribe <salida>/datos.json. --propio marca los canales como tuyos.
          --offline o ARQ_SIN_RED=1: no llama a la red y muestra el plan de llamadas.
analizar  Compara cada video con la mediana de su propio canal (empuje = vistas ÷ mediana); destacado si el empuje
          es --minimo o más. Aparta videos de menos de --madurez días y los cortos (≤ 60 s corto, 61 a 180 s
          quizá corto). Salta canales con menos de --min-videos videos útiles. Avisa si los datos tienen más de
          ${CADUCA_DIAS} días.

Nunca usa la búsqueda de la API (cuesta 100 unidades), nunca abre páginas de YouTube y nunca usa descargadores.

Salida: llave 0 sí / 1 no · traer 0 bien / 1 sin llave, sin red o cuota / 2 uso · analizar 0 bien / 1 ningún canal
con videos suficientes / 2 uso.`;

class ErrorUso extends Error {}
class ErrorDatos extends Error {}

const ESQUEMAS = {
  llave: {},
  traer: { "--canales": "texto", "--por-canal": "numero", "--tope-unidades": "numero", "--propio": "bandera", "--salida": "texto", "--offline": "bandera", "--json": "bandera" },
  analizar: { "--datos": "texto", "--minimo": "numero", "--madurez": "numero", "--min-videos": "numero", "--cortos": "texto", "--top": "numero", "--json": "bandera" },
};

export function leerArgumentos(argv) {
  if (argv.includes("--help") || argv.includes("-h")) return { ayuda: true };
  const sub = argv[0];
  if (!sub) throw new ErrorUso("falta el subcomando: llave, traer o analizar");
  const esquema = ESQUEMAS[sub];
  if (!esquema) throw new ErrorUso(`subcomando desconocido: ${sub} (usa llave, traer o analizar)`);
  const op = { sub };
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i];
    const tipo = esquema[a];
    if (!tipo) throw new ErrorUso(`opción desconocida para ${sub}: ${a}`);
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
  if (sub === "traer" && !op.canales) throw new ErrorUso("traer necesita --canales");
  if (sub === "analizar" && !op.datos) throw new ErrorUso("analizar necesita --datos");
  if (op.cortos && !["excluir", "incluir", "solo"].includes(op.cortos)) throw new ErrorUso("--cortos acepta excluir, incluir o solo");
  return op;
}

/** Saca un canal de un @, un id UC… o un enlace (solo se lee el texto; nunca se abre). */
export function normalizarCanal(entrada) {
  const s = String(entrada).trim();
  if (!s) return null;
  const h = s.match(/@([\w.\-À-ÿ]+)/u);
  if (h) return `@${h[1]}`;
  const id = s.match(/(UC[\w-]{20,})/);
  if (id) return id[1];
  if (/^[\w.\-]+$/.test(s)) return `@${s}`;
  return null;
}

/** Lista de canales desde «@a,@b» o desde un archivo con uno por renglón. */
export function leerCanales(valor) {
  let partes;
  if (fs.existsSync(valor) && fs.statSync(valor).isFile()) partes = fs.readFileSync(valor, "utf8").split(/[\r\n,]+/);
  else partes = String(valor).split(/[,\s]+/);
  const out = [];
  for (const p of partes) {
    const c = normalizarCanal(p);
    if (c && !out.includes(c)) out.push(c);
  }
  return out;
}

/** Plan de llamadas (sin la llave). */
export function planDeLlamadas(canales, porCanal = POR_CANAL) {
  const n = Math.min(porCanal, 50);
  return canales.flatMap((c) => [
    `GET /youtube/v3/channels?part=snippet,statistics,contentDetails&${c.startsWith("UC") ? `id=${c}` : `forHandle=${encodeURIComponent(c)}`}`,
    `GET /youtube/v3/playlistItems?part=contentDetails&playlistId=<subidas de ${c}>&maxResults=${n}`,
    `GET /youtube/v3/videos?part=snippet,statistics,contentDetails&id=<hasta ${n} ids>`,
  ]);
}

/**
 * Trae los canales. `pedir` es la función de red (por defecto fetch, dentro de comun.mjs); se inyecta para probar sin
 * internet. Devuelve { ok, datos?, mensaje, plan, unidades }.
 */
export async function traer({ canales, porCanal = POR_CANAL, tope = TOPE_UNIDADES, propio = false, offline = false, pedir, llave, cwd = process.cwd(), consultado = hoy() } = {}) {
  const unidades = canales.length * UNIDADES_POR_CANAL;
  const plan = planDeLlamadas(canales, porCanal);
  if (!canales.length) return { ok: false, mensaje: "no hay canales válidos: usa @nombre, un id UC… o un enlace", plan, unidades: 0 };
  if (unidades > tope) return { ok: false, mensaje: `traer ${canales.length} canales gasta ${unidades} unidades y el tope es ${tope}: no se llamó a la API. Sube --tope-unidades o quita canales.`, plan, unidades };
  if (offline || process.env.ARQ_SIN_RED === "1") return { ok: false, mensaje: `sin red (--offline o ARQ_SIN_RED=1): no se llamó a la API. Gastaría ${unidades} unidades con estas llamadas.`, plan, unidades };
  const k = llave ?? leerLlave(LLAVE, cwd);
  if (!k) return { ok: false, mensaje: `no: falta la llave ${LLAVE} (ponla en .env; cómo sacarla: references/api.md de esta skill). Si prefieres, pega una tabla con tus datos.`, plan, unidades };
  const datos = { consultado, fuente: "YouTube Data API v3", unidades: 0, canales: [] };
  for (const c of canales) {
    try {
      const r = await traerCanal(c, { porCanal: Math.min(porCanal, 50), pedir, llave: k });
      datos.unidades += r.unidades ?? UNIDADES_POR_CANAL;
      datos.canales.push(propio ? { ...r.canal, propio: true } : r.canal);
    } catch (e) {
      return { ok: false, mensaje: `no se pudo traer ${c}: ${e.message}`, plan, unidades: datos.unidades, datos: datos.canales.length ? datos : undefined };
    }
  }
  return { ok: true, datos, mensaje: `listo: ${datos.canales.length} canales, ${datos.unidades} unidades gastadas`, plan, unidades: datos.unidades };
}

// Forma del título: la da titulo.mjs (canon compartido). Se busca la función por nombre para no atarse a uno solo.
const fnForma = ["formaTitulo", "forma", "detectarForma", "clasificarForma"].map((n) => moduloTitulo[n]).find((f) => typeof f === "function");
const fnRevisar = ["revisarTitulo", "evaluarTitulo", "puntuarTitulo", "evaluar", "revisar", "analizar"].map((n) => moduloTitulo[n]).find((f) => typeof f === "function");
export function formaDe(titulo, lexico) {
  try {
    if (fnForma) {
      const f = fnForma(titulo, lexico);
      if (typeof f === "string") return f;
      if (f && f.id) return f.id;
    }
    if (fnRevisar) {
      const r = fnRevisar(titulo, { lexico });
      if (r && r.forma) return typeof r.forma === "string" ? r.forma : r.forma.id;
    }
  } catch { /* si titulo.mjs falla con un título raro, se deja como «otra» */ }
  return "otra";
}

export const cuboDe = (s) => CUBOS.find((c) => s <= c.hasta).nombre;
const diasEntre = (a, b) => (Date.parse(b) - Date.parse(a)) / 86400000;

/** Analiza datos.json. */
export function analizar(datos, opciones = {}) {
  const minimo = opciones.minimo ?? MINIMO_EMPUJE;
  const madurez = opciones.madurez ?? MADUREZ_DIAS;
  const minVideos = opciones.minVideos ?? MIN_VIDEOS;
  const cortos = opciones.cortos ?? "excluir";
  const top = opciones.top ?? TOP;
  const lexico = opciones.lexico || {};
  // Sin «consultado» (datos pegados a mano) no se inventa una fecha: la madurez de cada video se mide contra hoy, pero
  // la fecha de consulta queda como [FALTA] y se avisa que la regla de 30 días no se puede comprobar.
  const sinFecha = !datos.consultado;
  const ref = datos.consultado || opciones.hoy || hoy();
  const avisos = [];
  const edad = sinFecha ? 0 : diasEntre(ref, opciones.hoy || hoy());
  if (sinFecha) avisos.push(`los datos no traen la fecha de consulta («consultado»): no se puede comprobar la regla de ${CADUCA_DIAS} días; ponla en datos.json como AAAA-MM-DD o vuelve a traerlos`);
  if (edad > CADUCA_DIAS) avisos.push(`los datos se consultaron hace ${Math.floor(edad)} días (más de ${CADUCA_DIAS}): vuelve a traerlos antes de decidir`);

  const canales = [];
  const saltados = [];
  const todos = [];
  for (const c of datos.canales || []) {
    const conteo = { recientes: 0, cortos: 0, quiza_cortos: 0 };
    const utiles = [];
    for (const v of c.videos || []) {
      const dur = Number(v.duracion_s) || 0;
      const clase = dur <= CORTO_HASTA ? "corto" : dur <= QUIZA_CORTO_HASTA ? "quiza-corto" : "largo";
      if (diasEntre(v.publicado, ref) < madurez) { conteo.recientes++; continue; }
      if (clase === "corto") conteo.cortos++;
      if (clase === "quiza-corto") conteo.quiza_cortos++;
      const esCorto = clase !== "largo";
      if ((cortos === "excluir" && esCorto) || (cortos === "solo" && !esCorto)) continue;
      utiles.push({ ...v, clase });
    }
    if (utiles.length < minVideos) {
      saltados.push({ canal: c.nombre || c.handle || c.id, videos_utiles: utiles.length, motivo: `menos de ${minVideos} videos útiles` });
      continue;
    }
    const med = mediana(utiles.map((v) => Number(v.vistas) || 0));
    const videos = utiles.map((v) => {
      const empuje = med > 0 ? Math.round(((Number(v.vistas) || 0) / med) * 100) / 100 : 0;
      return { canal: c.nombre || c.handle, id: v.id, titulo: v.titulo, publicado: v.publicado, duracion_s: v.duracion_s, vistas: v.vistas, empuje, destacado: empuje >= minimo, forma: formaDe(v.titulo, lexico), cubo_duracion: cuboDe(Number(v.duracion_s) || 0), clase: v.clase };
    });
    todos.push(...videos);
    canales.push({ canal: c.nombre || c.handle, handle: c.handle, id: c.id, propio: Boolean(c.propio), mediana_vistas: med, videos_utiles: utiles.length, destacados: videos.filter((v) => v.destacado).length, apartados: conteo });
  }

  const destacados = todos.filter((v) => v.destacado).sort((a, b) => b.empuje - a.empuje);
  const resto = todos.filter((v) => !v.destacado);
  const comparar = (clave) => {
    const grupos = {};
    for (const v of todos) {
      grupos[v[clave]] ??= { destacados: 0, resto: 0 };
      grupos[v[clave]][v.destacado ? "destacados" : "resto"]++;
    }
    return grupos;
  };
  return {
    consultado: sinFecha ? "[FALTA]" : ref,
    parametros: { minimo, madurez, min_videos: minVideos, cortos },
    avisos,
    canales,
    saltados,
    total_destacados: destacados.length,
    total_resto: resto.length,
    usar_conteos: destacados.length < MIN_PARA_PORCENTAJE || resto.length < MIN_PARA_PORCENTAJE,
    destacados: destacados.slice(0, top),
    por_forma: comparar("forma"),
    por_duracion: comparar("cubo_duracion"),
  };
}

function textoAnalisis(r) {
  const l = [r.consultado === "[FALTA]" ? "Fecha de consulta: [FALTA]" : `Datos consultados: ${r.consultado}`];
  for (const a of r.avisos) l.push(`Aviso: ${a}`);
  for (const c of r.canales) l.push(`${c.canal}: mediana ${c.mediana_vistas} vistas · ${c.videos_utiles} videos útiles · ${c.destacados} destacados`);
  for (const s of r.saltados) l.push(`Saltado: ${s.canal} (${s.motivo}; tiene ${s.videos_utiles})`);
  l.push("", `Destacados (empuje ≥ ${r.parametros.minimo}):`);
  if (!r.destacados.length) l.push("  (ninguno)");
  for (const v of r.destacados) l.push(`  ${v.empuje}× · ${v.canal} · «${v.titulo}» · ${v.forma} · ${v.cubo_duracion} min`);
  l.push("", "Por forma (destacados / resto):");
  for (const [k, g] of Object.entries(r.por_forma)) l.push(`  ${k}: ${g.destacados} / ${g.resto}`);
  l.push("Por duración (destacados / resto):");
  for (const [k, g] of Object.entries(r.por_duracion)) l.push(`  ${k}: ${g.destacados} / ${g.resto}`);
  return l.join("\n") + "\n";
}

export async function principal(argv) {
  const op = leerArgumentos(argv);
  if (op.ayuda) { process.stdout.write(AYUDA + "\n"); return 0; }
  if (op.sub === "llave") {
    const hay = Boolean(leerLlave(LLAVE, process.cwd()));
    process.stdout.write(hay ? "sí: la llave de YouTube está configurada\n" : `no: falta (ponla en .env como ${LLAVE}=; cómo sacarla: references/api.md de esta skill)\n`);
    return hay ? 0 : 1;
  }
  if (op.sub === "traer") {
    const canales = leerCanales(op.canales);
    const r = await traer({ canales, porCanal: op.porCanal, tope: op.topeUnidades, propio: op.propio, offline: op.offline });
    if (r.ok && op.salida) {
      fs.mkdirSync(op.salida, { recursive: true });
      fs.writeFileSync(path.join(op.salida, "datos.json"), JSON.stringify(r.datos, null, 2) + "\n");
    }
    if (op.json) process.stdout.write(JSON.stringify(r, null, 2) + "\n");
    else {
      process.stdout.write(`${r.mensaje}\n`);
      if (!r.ok) process.stdout.write(`Plan de llamadas (${r.plan.length}):\n${r.plan.map((p) => `  ${p}`).join("\n")}\n`);
      else if (op.salida) process.stdout.write(`Guardado en ${path.join(op.salida, "datos.json")}\n`);
    }
    return r.ok ? 0 : 1;
  }
  if (!fs.existsSync(op.datos)) throw new ErrorDatos(`no encuentro ${op.datos}`);
  let datos;
  try { datos = JSON.parse(fs.readFileSync(op.datos, "utf8")); } catch { throw new ErrorDatos(`${op.datos} no es un JSON válido`); }
  const r = analizar(datos, { ...op, lexico: cargarLexico() });
  process.stdout.write(op.json ? JSON.stringify(r, null, 2) + "\n" : textoAnalisis(r));
  return r.canales.length ? 0 : 1;
}

const esUso = (e) => e instanceof ErrorUso || e?.name === "ErrorDeUso" || e?.constructor?.name === "ErrorDeUso";

if (process.argv[1] && fs.realpathSync(path.resolve(process.argv[1])) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  principal(process.argv.slice(2)).then(
    (codigo) => { process.exitCode = codigo; },
    (e) => {
      if (esUso(e)) { process.stderr.write(`Error de uso: ${e.message}\nPrueba con --help.\n`); process.exitCode = 2; }
      else { process.stderr.write(`No se pudo: ${e.message}\n`); process.exitCode = 1; }
    },
  );
}
