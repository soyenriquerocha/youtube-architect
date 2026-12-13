#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// auditoria.mjs: audita el canal propio en 4 frentes con datos de la persona (el quinto, retención, lo pone el
// subagente analista-de-retencion o la skill retencion). Los datos vienen de la YouTube Data API con su llave, de la
// tabla exportada de YouTube Studio o de una tabla pegada. Solo librería estándar de Node >= 20 más las copias
// locales de comun.mjs, gancho.mjs y titulo.mjs.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { leerCsv, mediana, normalizar, deTiempo, leerLlave, traerCanal, hoy, ErrorDeUso, ErrorDeDatos, cargarLexico } from "./comun.mjs";
import * as moduloGancho from "./gancho.mjs";
import * as moduloTitulo from "./titulo.mjs";

const AYUDA = `auditoria.mjs: audita tu canal con tus propios datos.

Uso:
  node auditoria.mjs llave
      Dice si la llave de YouTube (YOUTUBE_API_KEY) está configurada. Nunca imprime su valor. Sale 0 sí · 1 no.
  node auditoria.mjs traer --canal <@canal|UC…> [--por-canal 40] [--salida <carpeta>] [--offline] [--json]
      Trae tus últimos videos públicos con la YouTube Data API v3 (3 unidades de cuota). Guarda datos.json.
  node auditoria.mjs analizar --datos <datos.json|tabla.csv> [--ganchos <txt>] [--ultimos 12] [--hoy AAAA-MM-DD]
                    [--lexico <json>] [--json]
      Calcula 4 frentes: empaque, arranque, ritmo y rendimiento. El quinto (retención) lo pone el subagente
      analista-de-retencion o la skill retencion.

El CSV puede ser el export de YouTube Studio en español o en inglés: se reconocen las columnas título, fecha de
publicación, vistas, duración, impresiones y CTR. --ganchos: los primeros 20 s de 4 videos, un bloque por video
separado por una línea en blanco.
Salida: 0 bien · 1 menos de 8 videos, archivo ilegible, sin llave o sin red · 2 error de uso.
`;

// 12 videos: unos tres meses de un canal semanal; suficiente para ver una costumbre y no una racha.
export const ULTIMOS = 12;
// 8 videos como mínimo: con menos, un solo video mueve la mediana y cualquier estado sería azar.
export const MIN_VIDEOS = 8;
// Empaque: 75 y 50 son los mismos cortes de «listo» y «rehacer» de titulo.mjs, así el frente habla el mismo idioma.
export const EMPAQUE = { bien: 75, urgente: 50 };
// Arranque: de 4 ganchos, 3 en el mismo lado ya es costumbre y no un video suelto.
export const GANCHOS_PATRON = 3;
// Ritmo: variación (desviación ÷ media) de los días entre videos. 0.35 es publicar «casi siempre con la misma
// separación»; más de 0.8 es publicar por rachas.
export const RITMO = { bien: 0.35, urgente: 0.8 };
// Rendimiento: destacado con 2 veces la mediana o más (más bajo que en referentes porque aquí la persona conoce el
// contexto de cada video y puede descartar a mano); hundido con la mitad o menos.
export const DESTACADO = 2;
export const HUNDIDO = 0.5;
// Un tercio de hundidos ya es patrón y no mala suerte.
export const FRACCION_HUNDIDOS = 1 / 3;
// 10 días: un video más joven todavía está juntando vistas y no es comparable.
export const MADUREZ_DIAS = 10;
// Más de 180 s cuenta como video largo: la API no dice si algo es Short y hasta 3 minutos puede serlo.
export const CORTO_MAX_S = 180;
// 40 videos caben en una sola página de la API (máximo 50).
export const POR_CANAL = 40;
const DIA_MS = 86400000;
const MESES = { ene: 0, jan: 0, feb: 1, mar: 2, abr: 3, apr: 3, may: 4, jun: 5, jul: 6, ago: 7, aug: 7, sep: 8, set: 8, oct: 9, nov: 10, dic: 11, dec: 11 };
export const ORDEN_FRENTES = ["empaque", "arranque", "ritmo", "rendimiento", "retencion"];

const elegir = (mod, nombres) => nombres.map((n) => mod[n]).find((f) => typeof f === "function");
const fnGancho = elegir(moduloGancho, ["evaluarGancho", "puntuarGancho", "evaluar", "puntuar", "analizarGancho", "analizar"]);
const fnTitulo = elegir(moduloTitulo, ["evaluarTitulo", "puntuarTitulo", "revisarTitulo", "evaluar", "puntuar", "revisar", "analizar"]);
const primero = (r) => (Array.isArray(r) ? r[0] : r?.resultados ? r.resultados[0] : r);

export function puntuarTitulo(titulo, lexico) {
  if (!fnTitulo) return { total: null, veredicto: "sin-medir", forma: "sin-forma" };
  const r = primero(fnTitulo(titulo, { lexico }));
  return { total: Number(r?.total ?? r?.puntaje ?? 0), veredicto: r?.veredicto ?? "", forma: r?.forma ?? "sin-forma" };
}
export function puntuarGancho(texto, lexico) {
  if (!fnGancho) return { total: null, veredicto: "sin-medir" };
  const r = primero(fnGancho(texto, { lexico }));
  return { total: Number(r?.total ?? r?.puntaje ?? 0), veredicto: r?.veredicto ?? "" };
}

const redondear = (x, d = 2) => (x === null || !Number.isFinite(x) ? null : Math.round(x * 10 ** d) / 10 ** d);

export function leerFecha(v) {
  if (v === undefined || v === null || v === "") return null;
  const t = String(v).trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3]);
  m = t.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/);
  if (m) return Date.UTC(+m[3], +m[2] - 1, +m[1]);
  m = normalizar(t).match(/^(\d{1,2}) (?:de )?([a-z]{3})[a-z]* (?:de )?(\d{4})$/);
  if (m && m[2] in MESES) return Date.UTC(+m[3], MESES[m[2]], +m[1]);
  m = normalizar(t).match(/^([a-z]{3})[a-z]* (\d{1,2}),? (\d{4})$/);
  if (m && m[1] in MESES) return Date.UTC(+m[3], MESES[m[1]], +m[2]);
  return null;
}

function numero(v) {
  if (typeof v === "number") return v;
  if (v === undefined || v === null) return null;
  const t = String(v).replace(/%/g, "").replace(/\s/g, "").trim();
  if (!t) return null;
  const n = Number(/,\d{1,2}$/.test(t) ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

function duracionS(v) {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v === "number") return v;
  if (/^\d+(\.\d+)?$/.test(String(v).trim())) return Number(v);
  try {
    return deTiempo(String(v).trim());
  } catch {
    return null;
  }
}

// Reconoce columnas por nombre, en español o inglés. CTR va antes que impresiones porque su encabezado en español
// («Porcentaje de clics de las impresiones») también dice «impresiones».
const COLUMNAS = [
  ["ctr", /ctr|clics|click/],
  ["titulo", /titulo|title/],
  ["fecha", /publicacion|publish|fecha|date/],
  ["vistas", /^vistas$|^views$|visualizaciones/],
  ["duracion", /duracion|duration/],
  ["impresiones", /^impresiones$|^impressions$/],
];

export function filasCsv(texto) {
  const filas = leerCsv(texto);
  if (!filas.length) throw new ErrorDeDatos("el CSV no trae filas");
  const mapa = {};
  for (const h of Object.keys(filas[0])) {
    const n = normalizar(h).replace(/\(.*?\)/g, "").trim();
    for (const [clave, re] of COLUMNAS) if (!(clave in mapa) && re.test(n)) {
      mapa[clave] = h;
      break;
    }
  }
  if (!mapa.titulo || !mapa.fecha || !mapa.vistas) throw new ErrorDeDatos("el CSV necesita al menos las columnas título, fecha de publicación y vistas");
  return filas
    .filter((f) => String(f[mapa.titulo] ?? "").trim() && !/^total$/i.test(String(Object.values(f)[0] ?? "").trim()))
    .map((f) => ({
      titulo: String(f[mapa.titulo]).trim(),
      fecha: leerFecha(f[mapa.fecha]),
      vistas: numero(f[mapa.vistas]),
      duracion_s: mapa.duracion ? duracionS(f[mapa.duracion]) : null,
      impresiones: mapa.impresiones ? numero(f[mapa.impresiones]) : null,
      ctr: mapa.ctr ? numero(f[mapa.ctr]) : null,
    }));
}

export function leerDatos(texto) {
  const t = String(texto ?? "").replace(/^﻿/, "").trim();
  if (!t) throw new ErrorDeDatos("el archivo de datos está vacío");
  if (t.startsWith("{")) {
    let j;
    try {
      j = JSON.parse(t);
    } catch {
      throw new ErrorDeDatos("el archivo parece JSON pero no se puede leer");
    }
    const videos = j.canales ? j.canales.flatMap((c) => c.videos || []) : j.videos || [];
    return {
      consultado: j.consultado ? leerFecha(j.consultado) : null,
      videos: videos.map((v) => ({ titulo: v.titulo, fecha: leerFecha(v.publicado ?? v.fecha), vistas: numero(v.vistas), duracion_s: v.duracion_s ?? null, impresiones: v.impresiones ?? null, ctr: v.ctr ?? null })),
    };
  }
  return { consultado: null, videos: filasCsv(t) };
}

// Desviación estándar de muestra (n − 1): con pocos datos no subestima la variación.
function desviacionMuestra(xs) {
  if (xs.length < 2) return 0;
  const m = xs.reduce((s, x) => s + x, 0) / xs.length;
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1));
}

const cubo = (s) => (s === null ? "sin-dato" : s < 300 ? "<5" : s < 600 ? "5-10" : s < 1200 ? "10-20" : ">20");

export function analizar(datos, { ganchos = null, ultimos = ULTIMOS, hoyMs = null, lexico } = {}) {
  const lex = lexico ?? cargarLexico();
  const validos = datos.videos.filter((v) => v.titulo && v.fecha !== null && v.vistas !== null);
  if (validos.length < MIN_VIDEOS) throw new ErrorDeDatos(`hay ${validos.length} videos con fecha, título y vistas; se necesitan al menos ${MIN_VIDEOS} para auditar`);
  const referencia = hoyMs ?? datos.consultado ?? leerFecha(hoy());
  const recientes = [...validos].sort((a, b) => b.fecha - a.fecha).slice(0, ultimos);
  const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

  // 1. Empaque
  const titulos = recientes.map((v) => ({ titulo: v.titulo, ...puntuarTitulo(v.titulo, lex), ctr: v.ctr }));
  const puntajes = titulos.map((t) => t.total).filter((x) => x !== null);
  const medEmpaque = puntajes.length ? mediana(puntajes) : null;
  const empaque = {
    estado: medEmpaque === null ? "falta" : medEmpaque >= EMPAQUE.bien ? "bien" : medEmpaque >= EMPAQUE.urgente ? "atención" : "urgente",
    numero: medEmpaque,
    que_mide: "mediana del puntaje de titulo.mjs",
    titulos,
  };

  // 2. Arranque
  let arranque;
  if (!ganchos || !ganchos.length) arranque = { estado: "falta", numero: null, que_mide: "veredicto de gancho.mjs de los primeros 20 s", nota: "[FALTA: transcripción de los primeros 20 s de 4 videos (--ganchos)]" };
  else {
    const res = ganchos.map((g) => ({ texto: g, ...puntuarGancho(g, lex) }));
    const buenos = res.filter((r) => r.veredicto === "listo" || r.veredicto === "a pulir").length;
    const malos = res.filter((r) => r.veredicto === "rehacer").length;
    arranque = {
      estado: buenos >= GANCHOS_PATRON ? "bien" : malos >= GANCHOS_PATRON ? "urgente" : "atención",
      numero: `${buenos} de ${res.length} en listo o a pulir`,
      que_mide: "veredicto de gancho.mjs de los primeros 20 s",
      ganchos: res,
    };
  }

  // 3. Ritmo
  const fechas = recientes.map((v) => v.fecha).sort((a, b) => a - b);
  const huecos = fechas.slice(1).map((f, i) => (f - fechas[i]) / DIA_MS);
  const media = huecos.length ? huecos.reduce((s, x) => s + x, 0) / huecos.length : 0;
  const cv = media > 0 ? desviacionMuestra(huecos) / media : null;
  const ritmo = {
    estado: cv === null ? "falta" : cv <= RITMO.bien ? "bien" : cv <= RITMO.urgente ? "atención" : "urgente",
    numero: redondear(cv),
    que_mide: "variación de los días entre publicaciones (desviación ÷ media)",
    mediana_dias: huecos.length ? mediana(huecos) : null,
    hueco_mas_largo: huecos.length ? Math.max(...huecos) : null,
  };

  // 4. Rendimiento: solo videos largos y maduros; la mediana es la del propio canal.
  const maduros = validos.filter((v) => (v.duracion_s === null || v.duracion_s > CORTO_MAX_S) && (referencia - v.fecha) / DIA_MS >= MADUREZ_DIAS);
  const med = maduros.length ? mediana(maduros.map((v) => v.vistas)) : null;
  const conEmpuje = maduros.map((v) => ({ titulo: v.titulo, fecha: iso(v.fecha), vistas: v.vistas, empuje: med ? redondear(v.vistas / med) : null, forma: puntuarTitulo(v.titulo, lex).forma, cubo_duracion: cubo(v.duracion_s) }));
  const destacados = conEmpuje.filter((v) => v.empuje !== null && v.empuje >= DESTACADO).sort((a, b) => b.empuje - a.empuje);
  const hundidos = conEmpuje.filter((v) => v.empuje !== null && v.empuje <= HUNDIDO);
  const ultimosMaduros = [...conEmpuje].sort((a, b) => (a.fecha < b.fecha ? 1 : -1)).slice(0, ultimos);
  const destacadoReciente = ultimosMaduros.some((v) => v.empuje >= DESTACADO);
  const hundidosRecientes = ultimosMaduros.filter((v) => v.empuje <= HUNDIDO).length;
  const contar = (lista, clave) => lista.reduce((o, v) => ({ ...o, [v[clave]]: (o[v[clave]] || 0) + 1 }), {});
  const rendimiento = {
    estado: med === null ? "falta" : destacadoReciente ? "bien" : hundidosRecientes / Math.max(1, ultimosMaduros.length) >= FRACCION_HUNDIDOS ? "urgente" : "atención",
    numero: med,
    que_mide: `mediana de vistas de los videos largos con ${MADUREZ_DIAS} días o más`,
    videos_comparados: maduros.length,
    destacados,
    hundidos,
    por_forma: { destacados: contar(destacados, "forma"), hundidos: contar(hundidos, "forma"), todos: contar(conEmpuje, "forma") },
    por_duracion: { destacados: contar(destacados, "cubo_duracion"), hundidos: contar(hundidos, "cubo_duracion"), todos: contar(conEmpuje, "cubo_duracion") },
  };

  const retencion = { estado: "falta", numero: null, que_mide: "curvas de retención", nota: "[FALTA: lo pone el subagente analista-de-retencion o la skill retencion con los CSV de Studio]" };
  const frentes = { empaque, arranque, ritmo, rendimiento, retencion };
  const gravedad = { urgente: 2, "atención": 1 };
  const peor = ORDEN_FRENTES.filter((k) => gravedad[frentes[k].estado]).sort((a, b) => gravedad[frentes[b].estado] - gravedad[frentes[a].estado] || ORDEN_FRENTES.indexOf(a) - ORDEN_FRENTES.indexOf(b))[0] || null;

  return {
    referencia: iso(referencia),
    videos: validos.length,
    analizados: recientes.length,
    frentes,
    peor_frente: peor,
  };
}

export function texto(r) {
  const l = [`Auditoría (${r.analizados} videos recientes de ${r.videos}, referencia ${r.referencia}):`];
  for (const k of ORDEN_FRENTES) {
    const f = r.frentes[k];
    l.push(`  ${k}: ${f.estado}${f.numero !== null && f.numero !== undefined ? ` (${f.numero})` : ""} · ${f.que_mide}`);
  }
  if (r.frentes.rendimiento.destacados.length) l.push(`Destacados: ${r.frentes.rendimiento.destacados.map((v) => `${v.titulo} (×${v.empuje})`).join(" · ")}`);
  l.push(`Frente para el experimento: ${r.peor_frente ?? "ninguno en atención o urgente"}`);
  return l.join("\n") + "\n";
}

export function leerArgs(argv) {
  const [sub, ...resto] = argv;
  const op = { sub };
  if (!sub) throw new ErrorDeUso("falta el subcomando: llave, traer o analizar");
  if (sub === "--help" || sub === "-h") return { ...op, ayuda: true };
  if (!["llave", "traer", "analizar"].includes(sub)) throw new ErrorDeUso(`subcomando desconocido: ${sub}. Usa llave, traer o analizar`);
  for (let i = 0; i < resto.length; i++) {
    const a = resto[i];
    const sig = () => {
      const v = resto[++i];
      if (v === undefined || v.startsWith("--")) throw new ErrorDeUso(`a ${a} le falta su valor`);
      return v;
    };
    const entero = () => {
      const n = Number(sig());
      if (!Number.isInteger(n) || n < 1) throw new ErrorDeUso(`${a} necesita un número entero mayor que 0`);
      return n;
    };
    if (a === "--help" || a === "-h") op.ayuda = true;
    else if (a === "--json") op.json = true;
    else if (a === "--offline" && sub === "traer") op.offline = true;
    else if (a === "--canal" && sub === "traer") op.canal = sig();
    else if (a === "--salida" && sub === "traer") op.salida = sig();
    else if (a === "--por-canal" && sub === "traer") op.porCanal = Math.min(50, entero());
    else if (a === "--datos" && sub === "analizar") op.datos = sig();
    else if (a === "--ganchos" && sub === "analizar") op.ganchos = sig();
    else if (a === "--lexico" && sub === "analizar") op.lexico = sig();
    else if (a === "--ultimos" && sub === "analizar") op.ultimos = entero();
    else if (a === "--hoy" && sub === "analizar") {
      op.hoy = leerFecha(sig());
      if (op.hoy === null) throw new ErrorDeUso("--hoy va en formato AAAA-MM-DD");
    } else throw new ErrorDeUso(`opción desconocida para ${sub}: ${a}`);
  }
  if (op.ayuda) return op;
  if (sub === "traer" && !op.canal) throw new ErrorDeUso("falta --canal");
  if (sub === "analizar" && !op.datos) throw new ErrorDeUso("falta --datos");
  return op;
}

function leer(ruta) {
  try {
    return fs.readFileSync(path.resolve(ruta), "utf8");
  } catch (e) {
    throw new ErrorDeDatos(`no pude leer ${ruta}: ${e.code === "ENOENT" ? "no existe" : e.message}`);
  }
}

export const bloques = (t) => String(t).split(/\r?\n\s*\r?\n/).map((b) => b.trim()).filter(Boolean);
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
      if (op.offline || process.env.ARQ_SIN_RED === "1") throw new ErrorDeDatos(`sin red (--offline o ARQ_SIN_RED=1). Plan: 3 llamadas (channels, playlistItems, videos) para ${op.canal}, 3 unidades de cuota`);
      const llave = leerLlave("YOUTUBE_API_KEY", process.cwd());
      if (!llave) throw new ErrorDeDatos("falta la llave de YouTube: ponla en .env como YOUTUBE_API_KEY (cómo sacarla: references/api.md de la skill referentes)");
      const { canal, unidades } = await traerCanal(op.canal, { porCanal: op.porCanal ?? POR_CANAL, pedir, llave });
      const datos = { consultado: hoy(), fuente: "YouTube Data API v3", unidades, canales: [canal] };
      if (op.salida) {
        fs.mkdirSync(path.resolve(op.salida), { recursive: true });
        fs.writeFileSync(path.join(path.resolve(op.salida), "datos.json"), JSON.stringify(datos, null, 2) + "\n");
      }
      out(op, datos, `Traje ${canal.videos?.length ?? 0} videos (${unidades} unidades de cuota).${op.salida ? ` Guardados en ${path.join(op.salida, "datos.json")}.` : ""}\n`);
      return 0;
    }
    const datos = leerDatos(leer(op.datos));
    const ganchos = op.ganchos ? bloques(leer(op.ganchos)) : null;
    const r = analizar(datos, { ganchos, ultimos: op.ultimos ?? ULTIMOS, hoyMs: op.hoy ?? null, lexico: cargarLexico(op.lexico) });
    out(op, r, texto(r));
    return 0;
  } catch (e) {
    if (e instanceof ErrorDeUso) {
      process.stderr.write(`Error de uso: ${e.message}\nMira: node auditoria.mjs --help\n`);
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
