#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// semana.mjs: comprueba que el plan de la semana del canal quepa en las horas reales de la persona (con margen),
// revisa dependencias y días, y arma un plan B para la mitad del tiempo. Solo librería estándar de Node >= 20.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AYUDA = `semana.mjs: ¿cabe el plan de la semana en tus horas?

Uso:
  node semana.mjs <plan.json> --horas <n> [--costos <json>] [--margen 0.85] [--tope-dia 4] [--json]

plan.json: { "piezas": [ { "pieza", "tipo", "dia" | "dias", "prioridad", "horas"?, "depende_de"? } ] }
  tipo: largo · short-derivado · short-nuevo · comunidad · terminar (terminar exige "horas")
  dia: lunes a domingo · dias: varios días, p. ej. ["lunes", "miercoles", "jueves"]: las horas de la pieza se
  reparten parejo entre ellos (un largo no se hace en un solo día) y la pieza queda lista el último.
  prioridad: 1 es la más importante (debe haber exactamente una)
  ¿Un largo no cabe en tu semana? Pártelo en dos semanas con piezas «terminar»: la primera, guion y grabación
  ("horas": 4); la siguiente, edición y empaque ("horas": 5). Así publicas cada dos semanas sin romper el plan.

Revisa:
  a) la suma de horas cabe en horas × margen
  b) cada short-derivado tiene depende_de y su pieza va el mismo día o antes
  c) como máximo un largo, salvo que horas × margen alcance para dos
  d) ningún día pasa de --tope-dia horas (aviso)
  e) hay exactamente una pieza de prioridad 1
Calcula el plan B: lo que cabe en la mitad de tus horas, por prioridad y respetando dependencias.

Opciones:
  --horas <n>       Horas disponibles esta semana (obligatorio).
  --costos <json>   Archivo con horas por tipo, p. ej. { "largo": 7 }. Reemplaza los de partida.
  --margen <0-1>    Fracción de las horas que puede usar el plan (por defecto 0.85).
  --tope-dia <n>    Horas máximas por día antes de avisar (por defecto 4).
  --json            Imprime el resultado como JSON.
  --help            Muestra esta ayuda.

Salida: 0 cabe · 1 no cabe o hay errores · 2 error de uso.
`;

// Costos de partida en horas. No son medición: son una suma por etapas que la persona corrige con sus tiempos.
// largo 9: guion 2 + grabación 2 + edición 4 + título, miniatura y descripción 1 (video hablado a cámara).
// short-derivado 0.75: el material ya existe; solo elegir tramo, recortar, subtitular y titular.
// short-nuevo 1.5: hay que pensar y grabar algo nuevo, aunque sea corto; el doble que un derivado.
// comunidad 0.5: una publicación o encuesta con su imagen en la pestaña Publicaciones (antes Comunidad).
export const COSTOS = { largo: 9, "short-derivado": 0.75, "short-nuevo": 1.5, comunidad: 0.5 };
export const TIPOS = ["largo", "short-derivado", "short-nuevo", "comunidad", "terminar"];
// 0.85: casi toda semana trae un imprevisto; un plan que usa el 100 % de las horas se rompe el primer día.
export const MARGEN = 0.85;
// 4 horas por día: más que eso, además de un trabajo o la escuela, no se sostiene varios días seguidos.
export const TOPE_DIA = 4;
// El plan B usa la mitad de las horas: es el tamaño de una semana mala (enfermedad, entrega urgente, viaje).
export const FRACCION_PLAN_B = 0.5;
export const DIAS = ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"];

class ErrorUso extends Error {}
class ErrorDatos extends Error {}

const sinAcentos = (t) => String(t ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
const redondear = (x) => Math.round(x * 100) / 100;

export function indiceDia(dia) {
  const i = DIAS.indexOf(sinAcentos(dia));
  return i;
}

// Días de una pieza: «dias» (lista) o «dia» (uno). Devuelve los índices, o null si alguno no es válido.
function diasDe(p) {
  const lista = Array.isArray(p.dias) && p.dias.length ? p.dias : [p.dia];
  const idx = lista.map(indiceDia);
  return idx.some((i) => i < 0) ? null : [...new Set(idx)].sort((a, b) => a - b);
}

// Horas de una pieza: las suyas si las trae; si no, las del tipo. «terminar» sin horas es error de uso: solo la
// persona sabe cuánto le falta a algo empezado.
function horasDe(p, costos) {
  if (p.horas !== undefined && p.horas !== null) {
    const h = Number(p.horas);
    if (!Number.isFinite(h) || h < 0) throw new ErrorUso(`la pieza «${p.pieza}» tiene horas inválidas: ${p.horas}`);
    return h;
  }
  if (p.tipo === "terminar") throw new ErrorUso(`la pieza «${p.pieza}» es de tipo terminar y necesita "horas"`);
  return costos[p.tipo];
}

export function revisar(plan, { horas, costos = {}, margen = MARGEN, topeDia = TOPE_DIA } = {}) {
  if (!Number.isFinite(horas) || horas <= 0) throw new ErrorUso("--horas debe ser un número mayor que 0");
  if (!(margen > 0 && margen <= 1)) throw new ErrorUso("--margen debe estar entre 0 y 1");
  const lista = Array.isArray(plan) ? plan : plan?.piezas;
  if (!Array.isArray(lista) || lista.length === 0) throw new ErrorDatos("el plan no trae piezas");
  const tabla = { ...COSTOS, ...costos };
  const errores = [];
  const avisos = [];

  const piezas = lista.map((p, i) => {
    if (!p || !p.pieza) throw new ErrorDatos(`la pieza ${i + 1} no tiene nombre ("pieza")`);
    if (!TIPOS.includes(p.tipo)) throw new ErrorUso(`la pieza «${p.pieza}» tiene un tipo desconocido: ${p.tipo}. Usa: ${TIPOS.join(", ")}`);
    const dias = diasDe(p);
    if (!dias) errores.push(`la pieza «${p.pieza}» no tiene un día válido (lunes a domingo)`);
    // Para las dependencias cuenta el último día: la pieza queda lista cuando termina su última etapa.
    return { ...p, dias_i: dias || [], dia_i: dias ? dias[dias.length - 1] : -1, horas_calc: horasDe(p, tabla), prioridad: Number(p.prioridad) || 99 };
  });

  const disponibles = redondear(horas * margen);
  const horasPlan = redondear(piezas.reduce((s, p) => s + p.horas_calc, 0));
  if (horasPlan > disponibles) errores.push(`el plan suma ${horasPlan} h y con margen tienes ${disponibles} h (${horas} × ${margen})`);

  const porNombre = new Map(piezas.map((p) => [p.pieza, p]));
  for (const p of piezas.filter((x) => x.tipo === "short-derivado")) {
    if (!p.depende_de) {
      errores.push(`el short derivado «${p.pieza}» no dice de qué pieza sale ("depende_de")`);
      continue;
    }
    const madre = porNombre.get(p.depende_de);
    if (!madre) errores.push(`«${p.pieza}» depende de «${p.depende_de}», que no está en el plan`);
    else if (madre.dia_i >= 0 && p.dia_i >= 0 && madre.dia_i > p.dia_i) errores.push(`«${p.pieza}» va antes que «${madre.pieza}», de la que sale`);
  }

  const largos = piezas.filter((p) => p.tipo === "largo");
  const costoLargo = tabla.largo;
  if (largos.length > 1 && disponibles < 2 * costoLargo) errores.push(`hay ${largos.length} videos largos y con ${disponibles} h solo alcanza para uno`);

  const prioridad1 = piezas.filter((p) => p.prioridad === 1).length;
  if (prioridad1 !== 1) errores.push(`debe haber exactamente una pieza de prioridad 1 y hay ${prioridad1}`);

  const porDia = {};
  for (const p of piezas) for (const i of p.dias_i) porDia[DIAS[i]] = redondear((porDia[DIAS[i]] || 0) + p.horas_calc / p.dias_i.length);
  for (const [d, h] of Object.entries(porDia)) if (h > topeDia) avisos.push(`el ${d} suma ${h} h (más de ${topeDia})${piezas.some((p) => p.tipo === "largo" && p.dias_i.length === 1 && DIAS[p.dia_i] === d) ? `: reparte el largo en varios días con "dias"` : ""}`);

  // Plan B: por prioridad; una pieza entra si cabe en la mitad de las horas y su pieza madre ya entró.
  const topeB = redondear(horas * FRACCION_PLAN_B);
  const dentro = new Set();
  const fuera = [];
  let usadas = 0;
  for (const p of [...piezas].sort((a, b) => a.prioridad - b.prioridad)) {
    const madreOk = p.tipo !== "short-derivado" || dentro.has(p.depende_de);
    if (madreOk && usadas + p.horas_calc <= topeB) {
      dentro.add(p.pieza);
      usadas += p.horas_calc;
    } else fuera.push(p.pieza);
  }
  const planB = {
    horas_tope: topeB,
    horas: redondear(usadas),
    piezas: piezas.filter((p) => dentro.has(p.pieza)).map((p) => p.pieza),
    fuera,
  };
  if (largos.length && !largos.some((l) => dentro.has(l.pieza))) {
    avisos.push(`el plan B no incluye el video largo: con ${topeB} h no alcanza (cuesta ${largos[0].horas_calc} h)`);
  }

  return {
    cabe: errores.length === 0,
    horas_plan: horasPlan,
    horas_disponibles: disponibles,
    sobran: redondear(disponibles - horasPlan),
    por_dia: porDia,
    piezas: piezas.map((p) => ({ pieza: p.pieza, tipo: p.tipo, dia: Array.isArray(p.dias) && p.dias.length ? p.dias.join(", ") : p.dia, prioridad: p.prioridad, horas: p.horas_calc })),
    plan_b: planB,
    errores,
    avisos,
  };
}

export function texto(r) {
  const l = [];
  l.push(r.cabe ? "Cabe." : "No cabe.");
  l.push(`Horas del plan: ${r.horas_plan} · disponibles con margen: ${r.horas_disponibles} · sobran: ${r.sobran}`);
  for (const p of r.piezas) l.push(`  ${p.dia} · ${p.pieza} (${p.tipo}) · ${p.horas} h`);
  for (const e of r.errores) l.push(`Error: ${e}`);
  for (const a of r.avisos) l.push(`Aviso: ${a}`);
  l.push(`Plan B (${r.plan_b.horas_tope} h): ${r.plan_b.piezas.join(" · ") || "nada cabe"}`);
  return l.join("\n") + "\n";
}

export function leerArgs(argv) {
  const op = { pos: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const sig = () => {
      const v = argv[++i];
      if (v === undefined || v.startsWith("--")) throw new ErrorUso(`a ${a} le falta su valor`);
      return v;
    };
    const num = () => {
      const v = Number(sig());
      if (!Number.isFinite(v)) throw new ErrorUso(`${a} necesita un número`);
      return v;
    };
    if (a === "--help" || a === "-h") op.ayuda = true;
    else if (a === "--json") op.json = true;
    else if (a === "--horas") op.horas = num();
    else if (a === "--margen") op.margen = num();
    else if (a === "--tope-dia") op.topeDia = num();
    else if (a === "--costos") op.costos = sig();
    else if (a.startsWith("-")) throw new ErrorUso(`opción desconocida: ${a}`);
    else op.pos.push(a);
  }
  if (op.ayuda) return op;
  if (op.pos.length !== 1) throw new ErrorUso("falta la ruta del plan (un solo archivo)");
  if (op.horas === undefined) throw new ErrorUso("falta --horas");
  return op;
}

function leerJson(ruta, que) {
  try {
    return JSON.parse(fs.readFileSync(path.resolve(ruta), "utf8"));
  } catch (e) {
    throw new ErrorDatos(`no pude leer ${que} ${ruta}: ${e.code === "ENOENT" ? "no existe" : "no es JSON válido"}`);
  }
}

export function principal(argv = process.argv.slice(2)) {
  try {
    const op = leerArgs(argv);
    if (op.ayuda) {
      process.stdout.write(AYUDA);
      return 0;
    }
    const plan = leerJson(op.pos[0], "el plan");
    const costos = op.costos ? leerJson(op.costos, "los costos") : {};
    const r = revisar(plan, { horas: op.horas, costos, margen: op.margen ?? MARGEN, topeDia: op.topeDia ?? TOPE_DIA });
    process.stdout.write(op.json ? JSON.stringify(r, null, 2) + "\n" : texto(r));
    return r.cabe ? 0 : 1;
  } catch (e) {
    if (e instanceof ErrorUso) {
      process.stderr.write(`Error de uso: ${e.message}\nMira: node semana.mjs --help\n`);
      return 2;
    }
    if (e instanceof ErrorDatos) {
      process.stderr.write(`No pasa: ${e.message}\n`);
      return 1;
    }
    throw e;
  }
}

if (process.argv[1] && fs.realpathSync(path.resolve(process.argv[1])) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = principal();
}
