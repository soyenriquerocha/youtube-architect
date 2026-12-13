#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// cortes.mjs: lee una transcripción con tiempos (SRT, WebVTT, JSON de Whisper o de whisper.cpp) y propone la lista
// de cortes de una grabación: silencios, muletillas en español, tomas repetidas y arranques en falso. Escribe la
// lista en JSON, una EDL CMX3600 con los tramos que se conservan, marcadores CSV y una lista legible. No toca ningún
// video. Sin red, sin dependencias.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { leerTranscripcion, cargarLexico, normalizar, palabras, contenido, raiz } from "./comun.mjs";

// Estilos: a partir de cuántos segundos un hueco es silencio (pausa) y cuánto respiro fijo se deja a cada lado (aire).
// Por qué 0.7 s en «agil»: es donde una pausa deja de sonar a respiración y empieza a sentirse vacía en un video
// hablado. «natural» deja más aire para charlas pausadas; «frenetico» recorta casi todo. El respiro es fijo porque un
// corte pegado a la palabra suena igual de brusco con pausas cortas o largas.
export const ESTILOS = {
  natural: { pausa: 1.0, aire: 0.25 },
  agil: { pausa: 0.7, aire: 0.18 },
  frenetico: { pausa: 0.4, aire: 0.1 },
};
// Por qué 0.3 s: dos cortes más cerca que eso dejarían un pedazo de un cuarto de segundo que suena a error.
export const UNION = 0.3;
// Por qué 0.8: deja pasar frases parecidas a propósito («primero… segundo…») y atrapa la toma repetida.
export const SIMILITUD_TOMA = 0.8;
// Por qué 12 s: una frase repetida más lejos suele ser recapitulación a propósito, no un error de toma.
export const VENTANA_TOMA = 12;
// Por qué 4: con menos palabras de contenido, dos frases distintas se parecen por casualidad.
export const MIN_CONTENIDO_TOMA = 4;
// Segunda vía para frases hechas casi solo de palabras vacías («hoy te voy a enseñar un tipo de pan que es muy
// bueno»): si las dos tomas tienen 6 palabras o más y comparten al menos el 80 % de todas sus palabras (contando las
// vacías y midiendo contra la más larga), también es toma repetida. Por qué 6: con menos, dos frases cortas distintas
// («sí, eso es», «no, eso no») chocan por casualidad.
export const MIN_PALABRAS_TOMA = 6;
// Por qué 2 s: un arranque en falso se corrige casi de inmediato; más tarde ya es otra frase.
export const VENTANA_FALSO = 2;
// Por qué 0.25 s: con tiempos por palabra, una muletilla seguida de un respiro así de largo está suelta, no dentro
// de la frase.
export const PAUSA_MULETILLA = 0.25;
// Por qué 30 cuadros: la mayoría de las grabaciones de teléfono y cámara web; se cambia con --fps.
export const FPS = 30;
// Cuántas muletillas se muestran en el resumen: 5 caben en un renglón y bastan para ver tus hábitos.
export const TOP_MULETILLAS = 5;

// Excepciones fijas del léxico (§ references/muletillas.md). Palabras que, antes de «tipo», lo vuelven sustantivo.
const TIPO_ANTES = new Set(["un", "el", "ese", "este", "otro", "cada", "que", "algun", "ningun", "del", "mismo"]);
// Palabras que, antes de «bueno», lo vuelven adjetivo («muy bueno», «es bueno»).
const BUENO_ANTES = new Set(["muy", "tan", "mas", "es", "esta", "que"]);
const TIPOS = ["silencio", "muletilla", "repeticion", "falso"];

const AYUDA = `cortes.mjs: lista de cortes de una grabación a partir de su transcripción con tiempos.

Uso:
  node cortes.mjs <transcripción> [--estilo agil] [--pausa <s>] [--aire <s>] [--union ${UNION}]
                  [--solo silencio,muletilla,repeticion,falso] [--fps ${FPS}] [--lexico <json>] [--salida <dir>] [--json]

  <transcripción>  SRT, WebVTT, JSON de Whisper o de whisper.cpp (se detecta por el contenido).
  --estilo         natural (1.0 s / 0.25 s) · agil (0.7 s / 0.18 s, por defecto) · frenetico (0.4 s / 0.10 s).
  --pausa          segundos desde los que un hueco es silencio (pisa el estilo).
  --aire           segundos de respiro fijo a cada lado de un corte de silencio (pisa el estilo).
  --union          cortes más cerca que esto se funden en uno.
  --solo           tipos de corte a buscar, separados por coma.
  --fps            cuadros por segundo para la EDL y los marcadores (29.97, 23.976 y 59.94 van como NON-DROP en base 30, 24 y 60).
  --lexico         tu léxico personal (memoria/lexico.json).
  --salida         carpeta donde escribir cortes.json, cortes.edl, marcadores.csv y tiempos.txt.
  --json           imprime el resultado en JSON.

Los cortes «dudosa» se enlistan aparte y no suman a los segundos ahorrados. No toca ningún video.

Salida: 0 bien (aunque no haya cortes) · 1 transcripción ilegible o sin tiempos · 2 error de uso.`;

class ErrorUso extends Error {}
class ErrorDatos extends Error {}

const ESQUEMA = {
  "--estilo": "texto",
  "--pausa": "numero",
  "--aire": "numero",
  "--union": "numero",
  "--solo": "lista",
  "--fps": "numero",
  "--lexico": "texto",
  "--salida": "texto",
  "--json": "bandera",
};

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
      const n = Number(String(v).replace(",", "."));
      if (!Number.isFinite(n) || n < 0) throw new ErrorUso(`${a} necesita un número (llegó «${v}»)`);
      op[clave] = n;
    } else if (tipo === "lista") op[clave] = v.split(",").map((x) => x.trim()).filter(Boolean);
    else op[clave] = v;
  }
  if (op.estilo && !ESTILOS[op.estilo]) throw new ErrorUso(`estilo desconocido: ${op.estilo} (usa natural, agil o frenetico)`);
  for (const t of op.solo || []) if (!TIPOS.includes(t)) throw new ErrorUso(`tipo de corte desconocido en --solo: ${t}`);
  if (op.fps === 0) throw new ErrorUso("--fps necesita un número mayor que 0");
  return { op, pos };
}

const r1 = (x) => Math.round(x * 100) / 100;
const CIERRE = /[.?!…]/;

/** Parte un texto en fichas con la puntuación que las rodea. */
function fichasDeTexto(texto) {
  const out = [];
  const re = /[\p{L}\p{N}]+(?:['’][\p{L}]+)?/gu;
  let m;
  let ultimo = 0;
  while ((m = re.exec(texto))) {
    const antes = texto.slice(ultimo, m.index);
    if (out.length) out[out.length - 1].despues += antes;
    out.push({ raw: m[0], antes, despues: "", desde: m.index, hasta: m.index + m[0].length });
    ultimo = m.index + m[0].length;
  }
  if (out.length) out[out.length - 1].despues += texto.slice(ultimo);
  return out;
}

/**
 * Convierte los segmentos en fichas con tiempo. Con tiempos por palabra usa los reales; sin ellos, los estima
 * repartiendo el segmento según la posición de cada letra (y lo marca como estimado).
 */
export function fichas(segmentos) {
  const todas = [];
  let reales = false;
  segmentos.forEach((seg, s) => {
    let lista = [];
    if (Array.isArray(seg.palabras) && seg.palabras.length && seg.palabras.every((p) => Number.isFinite(p.ini) && Number.isFinite(p.fin))) {
      reales = true;
      for (const p of seg.palabras) {
        const fs2 = fichasDeTexto(p.texto);
        fs2.forEach((f, k) => {
          const paso = (p.fin - p.ini) / fs2.length;
          lista.push({ ...f, ini: p.ini + paso * k, fin: p.ini + paso * (k + 1), real: true });
        });
      }
      // La puntuación de Whisper viene pegada a cada palabra: la pasamos a «despues» de la ficha anterior.
      for (let k = 1; k < lista.length; k++) if (lista[k].antes.trim()) lista[k - 1].despues += lista[k].antes;
    } else {
      const fs2 = fichasDeTexto(seg.texto);
      const largo = Math.max(1, seg.texto.length);
      const dur = seg.fin - seg.ini;
      lista = fs2.map((f) => ({ ...f, ini: seg.ini + (dur * f.desde) / largo, fin: seg.ini + (dur * f.hasta) / largo, real: false }));
    }
    lista.forEach((f, k) => {
      f.norm = normalizar(f.raw);
      f.seg = s;
      f.primeraSeg = k === 0;
      f.ultimaSeg = k === lista.length - 1;
      f.coma = /,/.test(f.despues);
      f.interroga = /\?/.test(f.despues);
      f.abreInterroga = /¿/.test(f.antes);
      f.cierra = CIERRE.test(f.despues) || /\.\.\./.test(f.despues);
      todas.push(f);
    });
  });
  for (let i = 0; i < todas.length; i++) {
    const f = todas[i];
    const prev = todas[i - 1];
    // Abre oración: primera ficha, o la anterior cerró oración, o es inicio de segmento después de una pausa larga.
    f.abre = !prev || prev.cierra || (f.primeraSeg && f.ini - prev.fin >= 0.6);
    const sig = todas[i + 1];
    f.pausaDespues = sig && f.real && sig.real ? sig.ini - f.fin : sig && f.ultimaSeg ? sig.ini - f.fin : 0;
  }
  return { fichas: todas, reales };
}

/** Prepara las entradas del léxico: frase en fichas normalizadas o patrón. */
function prepararMuletillas(lexico) {
  const quitar = new Set((lexico.no_son_muletilla || []).map((x) => normalizar(typeof x === "string" ? x : x.texto)));
  const lista = [...(lexico.muletillas || [])];
  for (const extra of lexico.muletillas_extra || []) lista.push(typeof extra === "string" ? { texto: extra, contexto: "aislada" } : extra);
  const out = [];
  for (const m of lista) {
    if (!m || !m.texto) continue;
    if (m.contexto === "siempre") {
      try { out.push({ texto: m.texto, contexto: "siempre", re: new RegExp(`^(?:${m.texto})$`, "u"), n: 1 }); } catch { /* patrón inválido: se ignora */ }
      continue;
    }
    const partes = normalizar(m.texto).split(" ").filter(Boolean);
    if (!partes.length || quitar.has(partes.join(" "))) continue;
    out.push({ texto: m.texto, contexto: m.contexto || "aislada", partes, n: partes.length });
  }
  return out.sort((a, b) => b.n - a.n);
}

/** Busca muletillas según su contexto. Devuelve hallazgos con intervalo y certeza. */
export function buscarMuletillas(lista, entradas, { reales, aire }) {
  const hallazgos = [];
  const usadas = new Set();
  for (let i = 0; i < lista.length; i++) {
    if (usadas.has(i)) continue;
    for (const e of entradas) {
      const j = i + e.n - 1;
      if (j >= lista.length || lista[j].seg !== lista[i].seg) continue;
      const ok = e.re ? e.re.test(lista[i].norm) : e.partes.every((p, k) => lista[i + k].norm === p);
      if (!ok) continue;
      const a = lista[i];
      const z = lista[j];
      const prev = lista[i - 1] && lista[i - 1].seg === a.seg ? lista[i - 1] : null;
      const sig = lista[j + 1] && lista[j + 1].seg === a.seg ? lista[j + 1] : null;
      const norm = e.re ? "patron" : e.partes.join(" ");
      if (norm === "tipo" && ((prev && TIPO_ANTES.has(prev.norm)) || (sig && sig.norm === "de"))) continue;
      if (norm === "bueno" && prev && BUENO_ANTES.has(prev.norm)) continue;
      const entera = a.primeraSeg && z.ultimaSeg;
      const pausaReal = z.real && z.pausaDespues >= PAUSA_MULETILLA;
      if (norm === "este" && !entera && sig && !z.coma && !z.cierra && !pausaReal) continue;

      let cuenta = false;
      let certeza = "dudosa";
      if (e.contexto === "siempre") { cuenta = true; certeza = "segura"; }
      else if (e.contexto === "final") {
        cuenta = z.interroga && (a.abreInterroga || a.abre || (prev && prev.coma));
        certeza = "segura";
      } else if (e.contexto === "inicio") {
        cuenta = a.abre && (z.coma || pausaReal);
      } else {
        const repetida = sig && e.partes && e.partes.every((p, k) => lista[j + 1 + k] && lista[j + 1 + k].norm === p);
        const entreComas = (prev && prev.coma && (z.coma || z.cierra)) || (a.abre && z.coma);
        cuenta = entera || entreComas || repetida || pausaReal;
        certeza = entera ? "segura" : "dudosa";
      }
      if (!cuenta) continue;
      // Sin tiempos por palabra, lo que no es un segmento entero ni una coletilla al final queda como sugerencia.
      if (!reales && !entera && !(e.contexto === "final" && z.ultimaSeg)) certeza = "dudosa";
      let ini = a.ini;
      let fin = z.fin;
      if (entera) { ini = a.ini; fin = z.fin; }
      if (reales && sig) fin = Math.max(z.fin, sig.ini - aire);
      if (!reales && z.ultimaSeg && e.contexto === "final") fin = z.fin;
      hallazgos.push({ tipo: "muletilla", ini: r1(ini), fin: r1(fin), certeza, texto: lista.slice(i, j + 1).map((f) => f.raw).join(" "), muletilla: e.texto, contexto: e.contexto });
      for (let k = i; k <= j; k++) usadas.add(k);
      break;
    }
  }
  return hallazgos;
}

/** Huecos entre tramos de habla (palabras si hay tiempos reales; si no, segmentos). */
export function buscarSilencios(segmentos, lista, { reales, pausa, aire }) {
  const tramos = reales ? lista.map((f) => ({ ini: f.ini, fin: f.fin })) : segmentos.map((s) => ({ ini: s.ini, fin: s.fin }));
  const out = [];
  const huecos = [];
  if (tramos.length && tramos[0].ini >= pausa) huecos.push({ desde: 0, hasta: tramos[0].ini, inicio: true });
  for (let i = 1; i < tramos.length; i++) {
    const h = tramos[i].ini - tramos[i - 1].fin;
    if (h >= pausa) huecos.push({ desde: tramos[i - 1].fin, hasta: tramos[i].ini });
  }
  for (const h of huecos) {
    const ini = h.inicio ? 0 : h.desde + aire;
    const fin = h.hasta - aire;
    if (fin - ini > 0.01) out.push({ tipo: "silencio", ini: r1(ini), fin: r1(fin), certeza: "segura", hueco: r1(h.hasta - h.desde) });
  }
  return { cortes: out, huecos };
}

const raices = (texto, lexico) => new Set(contenido(palabras(texto), lexico).map(raiz));
function parecido(a, b) {
  if (!a.size || !b.size) return 0;
  let comun = 0;
  for (const x of a) if (b.has(x)) comun++;
  return comun / Math.min(a.size, b.size);
}

// Parecido con todas las palabras: lo común contra el conjunto más grande (más estricto que `parecido`).
function parecidoCompleto(a, b) {
  if (!a.size || !b.size) return 0;
  let comun = 0;
  for (const x of a) if (b.has(x)) comun++;
  return comun / Math.max(a.size, b.size);
}

// Mismas raíces de contenido en las dos tomas (lo que cambia son solo palabras vacías).
function mismas(a, b) {
  if (a.size !== b.size) return false;
  for (const x of a) if (!b.has(x)) return false;
  return true;
}

/** Tomas repetidas: se corta la primera y se conserva la última. */
export function buscarRepeticiones(segmentos, lexico) {
  const out = [];
  const bolsas = segmentos.map((s) => raices(s.texto, lexico));
  const listas = segmentos.map((s) => palabras(s.texto));
  const completas = listas.map((l) => new Set(l));
  const larga = (k) => listas[k].length >= MIN_PALABRAS_TOMA;
  for (let i = 0; i < segmentos.length; i++) {
    if (bolsas[i].size < MIN_CONTENIDO_TOMA && !larga(i)) continue;
    for (let j = i + 1; j < segmentos.length && segmentos[j].ini - segmentos[i].fin <= VENTANA_TOMA; j++) {
      let p = bolsas[i].size >= MIN_CONTENIDO_TOMA && bolsas[j].size >= MIN_CONTENIDO_TOMA ? parecido(bolsas[i], bolsas[j]) : 0;
      let certeza = "segura";
      if (p < SIMILITUD_TOMA && larga(i) && larga(j)) {
        const completo = parecidoCompleto(completas[i], completas[j]);
        // Por la segunda vía solo es «segura» si las dos tomas tienen las mismas raíces de contenido: «una taza de
        // harina» / «una taza de azúcar» o «el primer error» / «el segundo error» cambian una palabra que importa,
        // así que salen «dudosa» y se releen antes de cortar.
        if (completo > p) { p = completo; certeza = mismas(bolsas[i], bolsas[j]) ? "segura" : "dudosa"; }
      }
      if (p >= SIMILITUD_TOMA) {
        out.push({ tipo: "repeticion", ini: r1(segmentos[i].ini), fin: r1(segmentos[i].fin), certeza, texto: segmentos[i].texto.trim(), similitud: r1(p), se_conserva: r1(segmentos[j].ini) });
        break;
      }
    }
  }
  return out;
}

/** Arranques en falso: 1 a 3 palabras sin cierre, y enseguida otra frase que empieza igual. */
export function buscarFalsos(segmentos) {
  const out = [];
  for (let i = 0; i + 1 < segmentos.length; i++) {
    const a = segmentos[i];
    const b = segmentos[i + 1];
    const pa = palabras(a.texto);
    if (pa.length < 1 || pa.length > 3 || CIERRE.test(a.texto.trim().slice(-1))) continue;
    if (b.ini - a.fin >= VENTANA_FALSO) continue;
    const n = Math.min(2, pa.length);
    const pb = palabras(b.texto);
    if (pb.length > pa.length && pa.slice(0, n).every((w, k) => pb[k] === w)) {
      out.push({ tipo: "falso", ini: r1(a.ini), fin: r1(b.ini), certeza: "segura", texto: a.texto.trim() });
    }
  }
  return out;
}

/** Funde los cortes que se tocan o quedan a menos de `union` segundos; el tipo es el del tramo más largo. */
export function fundir(cortes, union) {
  const orden = [...cortes].sort((a, b) => a.ini - b.ini);
  const out = [];
  for (const c of orden) {
    const u = out[out.length - 1];
    if (u && c.ini - u.fin < union) {
      const largoU = u._largo;
      const largoC = c.fin - c.ini;
      if (largoC > largoU) { u.tipo = c.tipo; u._largo = largoC; }
      u.fin = Math.max(u.fin, c.fin);
      u.partes.push(...(c.partes || [c.tipo]));
      if (c.texto) u.texto = u.texto ? `${u.texto} / ${c.texto}` : c.texto;
    } else out.push({ ...c, partes: [c.tipo], _largo: c.fin - c.ini });
  }
  return out.map(({ _largo, ...c }) => ({ ...c, ini: r1(c.ini), fin: r1(c.fin), segundos: r1(c.fin - c.ini) }));
}

/** Tramos que se conservan: el complemento de los cortes dentro de [0, duración]. */
export function conservar(cortes, duracion) {
  const out = [];
  let t = 0;
  for (const c of cortes) {
    if (c.ini > t) out.push({ ini: r1(t), fin: r1(Math.min(c.ini, duracion)) });
    t = Math.max(t, c.fin);
  }
  if (t < duracion) out.push({ ini: r1(t), fin: r1(duracion) });
  return out.filter((x) => x.fin - x.ini > 0.005);
}

/** Corre todo el análisis sobre una transcripción ya leída. */
export function analizar(transcripcion, opciones = {}) {
  const estilo = ESTILOS[opciones.estilo || "agil"];
  const pausa = opciones.pausa ?? estilo.pausa;
  const aire = opciones.aire ?? estilo.aire;
  const union = opciones.union ?? UNION;
  const solo = new Set(opciones.solo && opciones.solo.length ? opciones.solo : TIPOS);
  const lexico = opciones.lexico || {};
  const segmentos = transcripcion.segmentos;
  const duracion = Math.max(transcripcion.duracion || 0, segmentos.length ? segmentos[segmentos.length - 1].fin : 0);
  const { fichas: lista, reales } = fichas(segmentos);

  const sil = buscarSilencios(segmentos, lista, { reales, pausa, aire });
  let todos = [];
  if (solo.has("silencio")) todos.push(...sil.cortes);
  if (solo.has("muletilla")) todos.push(...buscarMuletillas(lista, prepararMuletillas(lexico), { reales, aire }));
  if (solo.has("repeticion")) todos.push(...buscarRepeticiones(segmentos, lexico));
  if (solo.has("falso")) todos.push(...buscarFalsos(segmentos));

  const seguros = fundir(todos.filter((c) => c.certeza === "segura"), union);
  const dudosos = todos.filter((c) => c.certeza === "dudosa").sort((a, b) => a.ini - b.ini).map((c) => ({ ...c, segundos: r1(c.fin - c.ini) }));
  const tramos = conservar(seguros, duracion);
  const ahorrados = r1(seguros.reduce((a, c) => a + Math.max(0, Math.min(c.fin, duracion) - c.ini), 0));
  const final = r1(tramos.reduce((a, t) => a + (t.fin - t.ini), 0));

  const totalPalabras = segmentos.reduce((a, s) => a + palabras(s.texto).length, 0);
  const silencioTotal = sil.huecos.reduce((a, h) => a + (h.hasta - h.desde), 0);
  const habla = Math.max(0.001, duracion - silencioTotal);
  const ppm = Math.round(totalPalabras / (habla / 60));

  const conteo = new Map();
  for (const c of todos) if (c.tipo === "muletilla") conteo.set(c.muletilla, (conteo.get(c.muletilla) || 0) + 1);
  const top = [...conteo.entries()].sort((a, b) => b[1] - a[1]).slice(0, TOP_MULETILLAS).map(([texto, veces]) => ({ texto, veces }));

  return {
    archivo: opciones.archivo || null,
    formato: transcripcion.formato,
    estilo: opciones.estilo || "agil",
    parametros: { pausa, aire, union, fps: opciones.fps || FPS },
    resumen: {
      duracion_original: r1(duracion),
      segundos_ahorrados: ahorrados,
      duracion_final: final,
      porcentaje: duracion ? r1((ahorrados / duracion) * 100) : 0,
      ppm,
      palabras: totalPalabras,
      muletillas_top: top,
      sin_tiempos_por_palabra: !reales,
      cortes: seguros.length,
      dudosos: dudosos.length,
    },
    cortes: seguros,
    dudosos,
    conservar: tramos,
  };
}

/**
 * Segundos a código de tiempo HH:MM:SS:FF sin salto de cuadros (NON-DROP). Con fps fraccionarios (23.976, 29.97,
 * 59.94) se cuentan los cuadros reales y se escriben en base del entero más cercano (24, 30, 60), que es como los
 * editores leen un código NON-DROP. Así nunca sale un cuadro con decimales.
 */
export function codigo(seg, fps = FPS) {
  const base = Math.max(1, Math.round(fps));
  const total = Math.round(seg * fps);
  const ff = total % base;
  const s = Math.floor(total / base);
  const p = (n) => String(n).padStart(2, "0");
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}:${p(ff)}`;
}

/** EDL CMX3600 con los tramos que se conservan, uno detrás de otro en la línea de tiempo. */
export function edl(resultado, nombre = "grabacion") {
  const fps = resultado.parametros.fps;
  const l = [`TITLE: cortes ${nombre}`, "FCM: NON-DROP FRAME", ""];
  let grabado = 0;
  resultado.conservar.forEach((t, i) => {
    const dur = t.fin - t.ini;
    l.push(`${String(i + 1).padStart(3, "0")}  AX       AA/V  C        ${codigo(t.ini, fps)} ${codigo(t.fin, fps)} ${codigo(grabado, fps)} ${codigo(grabado + dur, fps)}`);
    l.push(`* FROM CLIP NAME: ${nombre}`);
    l.push("");
    grabado += dur;
  });
  return l.join("\n");
}

export function marcadores(resultado) {
  const fps = resultado.parametros.fps;
  const l = ["nombre,inicio,duracion,nota"];
  const todos = [...resultado.cortes.map((c) => ({ ...c, est: "cortar" })), ...resultado.dudosos.map((c) => ({ ...c, est: "revisar" }))].sort((a, b) => a.ini - b.ini);
  todos.forEach((c, i) => {
    const nota = `${c.est}${c.texto ? `: ${c.texto}` : ""}`.replace(/"/g, "'");
    l.push(`${c.tipo}-${i + 1},${codigo(c.ini, fps)},${codigo(c.fin - c.ini, fps)},"${nota}"`);
  });
  return l.join("\n") + "\n";
}

/** 62.4 → «1:02.4». */
export function legible(seg) {
  const m = Math.floor(seg / 60);
  const s = (seg - m * 60).toFixed(1).padStart(4, "0");
  return `${m}:${s}`;
}

export function tiempos(resultado) {
  const l = ["Cortes (seguros):"];
  for (const c of resultado.cortes) l.push(`de ${legible(c.ini)} a ${legible(c.fin)} · ${c.tipo}${c.texto ? ` · «${c.texto}»` : ""}`);
  if (!resultado.cortes.length) l.push("(ninguno)");
  l.push("", "Para revisar (dudosos, no suman al tiempo ahorrado):");
  for (const c of resultado.dudosos) l.push(`de ${legible(c.ini)} a ${legible(c.fin)} · ${c.tipo}${c.texto ? ` · «${c.texto}»` : ""}`);
  if (!resultado.dudosos.length) l.push("(ninguno)");
  return l.join("\n") + "\n";
}

function aTexto(r) {
  const s = r.resumen;
  const l = [
    `Transcripción: ${r.archivo || "(sin nombre)"} (${r.formato}) · estilo ${r.estilo}`,
    `Ahorras ${s.segundos_ahorrados} s de ${s.duracion_original} s (${s.porcentaje} %) · duración final ${s.duracion_final} s`,
    `Tu ritmo: ${s.ppm} palabras por minuto · ${s.cortes} cortes seguros · ${s.dudosos} para revisar`,
  ];
  if (s.muletillas_top.length) l.push(`Muletillas más frecuentes: ${s.muletillas_top.map((m) => `${m.texto} (${m.veces})`).join(", ")}`);
  if (s.sin_tiempos_por_palabra) l.push("Aviso: la transcripción no trae tiempos por palabra; las muletillas a media frase salen como dudosas.");
  l.push("", tiempos(r).trimEnd());
  return l.join("\n") + "\n";
}

export function principal(argv) {
  const { op, pos } = leerArgumentos(argv);
  if (op.ayuda) { process.stdout.write(AYUDA + "\n"); return 0; }
  if (pos.length !== 1) throw new ErrorUso("falta la ruta de la transcripción (un solo archivo)");
  if (!fs.existsSync(pos[0])) throw new ErrorDatos(`no encuentro la transcripción: ${pos[0]}`);
  const t = leerTranscripcion(pos[0]);
  const lexico = cargarLexico(op.lexico);
  const r = analizar(t, { ...op, lexico, archivo: path.basename(pos[0]) });
  if (op.salida) {
    fs.mkdirSync(op.salida, { recursive: true });
    const nombre = path.basename(pos[0]).replace(/\.[^.]+$/, "");
    fs.writeFileSync(path.join(op.salida, "cortes.json"), JSON.stringify(r, null, 2) + "\n");
    fs.writeFileSync(path.join(op.salida, "cortes.edl"), edl(r, nombre));
    fs.writeFileSync(path.join(op.salida, "marcadores.csv"), marcadores(r));
    fs.writeFileSync(path.join(op.salida, "tiempos.txt"), tiempos(r));
  }
  process.stdout.write(op.json ? JSON.stringify(r, null, 2) + "\n" : aTexto(r));
  return 0;
}

const esUso = (e) => e instanceof ErrorUso || e?.name === "ErrorDeUso" || e?.constructor?.name === "ErrorDeUso";

if (process.argv[1] && fs.realpathSync(path.resolve(process.argv[1])) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  try {
    process.exitCode = principal(process.argv.slice(2));
  } catch (e) {
    if (esUso(e)) { process.stderr.write(`Error de uso: ${e.message}\nPrueba con --help.\n`); process.exitCode = 2; }
    else { process.stderr.write(`No se pudo leer la transcripción: ${e.message}\n`); process.exitCode = 1; }
  }
}
