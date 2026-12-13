// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// titulo.mjs (canon en scripts/comun/, copias en empaque, referentes y auditoria): regla de 100 caracteres, siglas,
// números en palabra, signos sin pareja, eco con la miniatura, archivo con «||» y --visible. Títulos inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { evaluarTitulo, formaTitulo, leerPares } from "../scripts/comun/titulo.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(RAIZ, "scripts", "comun", "titulo.mjs");
const correr = (args) => {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8" });
  return { codigo: r.status, stdout: r.stdout, stderr: r.stderr };
};
const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "titulo-"));
const archivo = (nombre, texto) => { const r = path.join(carpeta, nombre); fs.writeFileSync(r, texto); return r; };

test("--help sale 0 en español; opción desconocida sale 2; --json es JSON válido", () => {
  const h = correr(["--help"]);
  assert.equal(h.codigo, 0);
  assert.match(h.stdout, /Uso:/);
  assert.match(h.stdout, /título/);
  assert.equal(correr(["--titulo", "Hola", "--nada"]).codigo, 2);
  assert.equal(correr([]).codigo, 2);
  const j = correr(["--titulo", "3 errores al regar tu huerta de azotea", "--json"]);
  assert.equal(j.codigo, 0, j.stderr);
  assert.equal(JSON.parse(j.stdout).resultados[0].forma, "numero-lista");
});

test("un título de 101 caracteres es error, puntaje 0 y salida 1", () => {
  const t = "a".repeat(101);
  const r = evaluarTitulo(t);
  assert.equal(r.total, 0);
  assert.ok(r.errores.some((e) => /100 caracteres/.test(e)));
  assert.equal(correr(["--titulo", t]).codigo, 1);
});

test("«IA» y «SEO» no cuentan como mayúsculas; «INCREÍBLE GRATIS» sí", () => {
  assert.equal(evaluarTitulo("Cómo usar IA y SEO para tu tienda en 2026").revisiones.mayusculas, 10);
  assert.equal(evaluarTitulo("INCREÍBLE GRATIS: cómo usar la composta").revisiones.mayusculas, 0);
});

test("un número en palabra («tres») cuenta como concreto", () => {
  assert.equal(evaluarTitulo("tres errores al regar tu huerta").revisiones.concreto, 20);
  assert.equal(evaluarTitulo("errores al regar la huerta de azotea").revisiones.concreto, 0);
});

test("«¿Por qué…» sin cierre falla «limpio»; con cierre pasa", () => {
  assert.equal(evaluarTitulo("¿Por qué se rajan tus jitomates").revisiones.limpio, 0);
  assert.equal(evaluarTitulo("¿Por qué se rajan tus jitomates?").revisiones.limpio, 10);
});

test("miniatura «3 ERRORES» con título «3 errores que cometes al…» da eco; una de 25 caracteres avisa", () => {
  const r = evaluarTitulo("3 errores que cometes al regar tu huerta", { miniatura: "3 ERRORES" });
  assert.ok(r.miniatura.eco.length >= 1);
  assert.ok(r.avisos.some((a) => /repite el título/.test(a)));
  const larga = evaluarTitulo("3 errores que cometes al regar tu huerta", { miniatura: "NO LOS RIEGUES DE NOCHE YA" });
  assert.equal(larga.miniatura.miniatura_largo, 26);
  assert.ok(larga.avisos.some((a) => /pasa de 18/.test(a)));
  assert.equal(larga.miniatura.eco.length, 0);
});

test("un archivo con «||» devuelve la forma de cada título", () => {
  const f = archivo("pares.txt", "3 errores al regar tu huerta || NO DE NOCHE || maceta rajada\nCómo germinar chiles en una servilleta || 5 DÍAS\n¿Por qué se rajan tus jitomates? || OTRA VEZ\nProbé 30 días regar con botellas || ¿FUNCIONÓ?\n");
  const pares = leerPares(fs.readFileSync(f, "utf8"));
  assert.equal(pares.length, 4);
  assert.equal(pares[0].idea, "maceta rajada");
  const j = correr(["--archivo", f, "--json"]);
  assert.equal(j.codigo, 0, j.stderr);
  assert.deepEqual(JSON.parse(j.stdout).resultados.map((r) => r.forma), ["numero-lista", "como", "por-que", "lo-probe"]);
});

test("--visible 40 cambia lo que se alcanza a leer", () => {
  const t = "Cómo germinar chiles en una servilleta húmeda en solo cinco días";
  assert.equal(evaluarTitulo(t, { visible: 40 }).visible.length, 40);
  assert.equal(evaluarTitulo(t).visible.length, 50);
  assert.equal(evaluarTitulo(t, { visible: 40 }).revisiones.promesa_al_frente, 10, "no cabe completo: la mitad");
});

test("formas: versus, contra, extremo, historia y otra", () => {
  assert.equal(formaTitulo("Salsa verde cocida o cruda"), "versus");
  assert.equal(formaTitulo("Deja de regar tus plantas de noche"), "contra");
  assert.equal(formaTitulo("El mejor sustrato para macetas chicas"), "extremo");
  assert.equal(formaTitulo("El día que perdí toda mi cosecha"), "historia");
  assert.equal(formaTitulo("Composta en departamento"), "otra");
});

test("títulos vacíos de promesa («cosas», «hola a todos», «VLOG») quedan en «rehacer»", () => {
  for (const t of ["cosas", "hola a todos", "VLOG"]) assert.equal(evaluarTitulo(t).veredicto, "rehacer", t);
});

test("promesas de humo («garantizado», «dinero fácil», «viral») restan y no dejan el título en «listo»", () => {
  const r = evaluarTitulo("Cómo gané $10,000 en 30 días con YouTube (garantizado)");
  assert.equal(r.revisiones.sin_humo, 0);
  assert.notEqual(r.veredicto, "listo");
  for (const t of ["Dinero fácil con tu huerta en 2026", "El truco viral para regar tu huerta", "Huerta en azotea: cosecha asegurada en 30 días"]) {
    const x = evaluarTitulo(t);
    assert.equal(x.revisiones.sin_humo, 0, t);
    assert.notEqual(x.veredicto, "listo", t);
  }
  assert.equal(evaluarTitulo("3 errores al regar tu huerta de azotea").revisiones.sin_humo, 15);
});

test("promesas de ingresos («millonario», «ingresos pasivos», «sin esfuerzo») no salen «listo»", () => {
  for (const t of ["Hazte millonario en 30 días con YouTube", "Ingresos pasivos con tu canal de cocina", "Haz pan sin esfuerzo y vive de YouTube", "Cómo hacerte rico con tu huerta", "Hazte rico de la noche a la mañana con shorts"]) {
    const x = evaluarTitulo(t);
    assert.equal(x.revisiones.sin_humo, 0, t);
    assert.notEqual(x.veredicto, "listo", t);
  }
});
