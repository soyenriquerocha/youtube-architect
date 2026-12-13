// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// lexico-es.json (canon en scripts/comun/): JSON válido, conteos dentro de rango, regex que compilan, sin duplicados,
// y el léxico personal que suma sin reemplazar.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cargarLexico, normalizar } from "../scripts/comun/comun.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const lex = JSON.parse(fs.readFileSync(path.join(RAIZ, "scripts", "comun", "lexico-es.json"), "utf8"));

// Rangos acordados en el plano: quien sume entradas no debe salirse de ellos.
const RANGOS = {
  muletillas: [32, 32], vacias: [140, 180], aperturas_lentas: [18, 18], vagas: [24, 24], humo: [27, 27], tension: [28, 28],
  intriga: [16, 16], segunda_persona: [34, 34], cierres: [8, 8], anaforas: [15, 15], giros: [12, 12], transiciones: [18, 18],
  pedidos: [10, 10], tipos_gancho: [12, 12], formas_titulo: [9, 9], siglas_permitidas: [13, 13],
};

test("conteos dentro de rango", () => {
  for (const [k, [min, max]] of Object.entries(RANGOS)) {
    assert.ok(Array.isArray(lex[k]), k);
    assert.ok(lex[k].length >= min && lex[k].length <= max, `${k}: ${lex[k].length} fuera de ${min}-${max}`);
  }
  assert.deepEqual(Object.keys(lex.comentarios).sort(), ["agradecimiento", "correccion", "idea", "pregunta", "ruido", "sensible"]);
});

test("muletillas con los cuatro contextos y regex válidas en «siempre»", () => {
  const por = {};
  for (const m of lex.muletillas) por[m.contexto] = (por[m.contexto] || 0) + 1;
  assert.deepEqual(Object.keys(por).sort(), ["aislada", "final", "inicio", "siempre"]);
  for (const m of lex.muletillas.filter((x) => x.contexto === "siempre")) assert.doesNotThrow(() => new RegExp(`^(?:${m.texto})$`, "u"), m.texto);
  const nombres = lex.muletillas.map((m) => m.texto);
  for (const t of ["este", "o sea", "bueno", "¿no?", "tipo"]) assert.ok(nombres.includes(t), t);
});

test("todos los patrones de tipos de gancho y formas de título compilan; ids únicos", () => {
  for (const lista of [lex.tipos_gancho, lex.formas_titulo]) {
    const ids = lista.map((x) => x.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const x of lista) {
      assert.ok(x.patrones.length >= 1, x.id);
      for (const re of x.patrones) assert.doesNotThrow(() => new RegExp(re, "u"), `${x.id}: ${re}`);
    }
  }
  for (const g of lex.tipos_gancho) for (const k of ["nombre", "forma", "sirve_cuando", "falla_cuando"]) assert.ok(g[k], `${g.id}.${k}`);
});

test("sin duplicados (ya normalizados) dentro de cada lista", () => {
  const listas = Object.entries(lex).filter(([, v]) => Array.isArray(v) && typeof v[0] === "string");
  listas.push(...Object.entries(lex.comentarios).map(([k, v]) => [`comentarios.${k}`, v]));
  for (const [k, v] of listas) {
    const n = v.map((x) => normalizar(x) || x);
    assert.equal(new Set(n).size, n.length, `${k} tiene duplicados`);
  }
});

test("«vacias» contiene «de» y no contiene «error»", () => {
  assert.ok(lex.vacias.includes("de"));
  assert.ok(!lex.vacias.includes("error"));
});

test("el léxico personal suma sin reemplazar", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "lexico-"));
  const f = path.join(d, "lexico.json");
  fs.writeFileSync(f, JSON.stringify({ muletillas_extra: ["ajá"], no_son_muletilla: ["literal"], vagas_extra: ["chido"], nombres_propios: ["Chapultepec"], pesos_gancho: null }));
  const l = cargarLexico(f);
  assert.deepEqual(l.muletillas_extra, ["ajá"]);
  assert.ok(l.vagas.includes("chido") && l.vagas.includes("cosas"));
  assert.deepEqual(l.nombres_propios, ["Chapultepec"]);
  assert.equal(l.muletillas.length, lex.muletillas.length);
  assert.equal(cargarLexico(path.join(d, "no-existe.json")).vagas.length, lex.vagas.length);
});
