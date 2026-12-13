// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// descripcion.mjs (skill seo): límites de YouTube, cobertura de búsquedas, arranque, hashtags y capítulos.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { revisar } from "../skills/seo/scripts/descripcion.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(RAIZ, "skills", "seo", "scripts", "descripcion.mjs");
const correr = (args) => {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8" });
  return { codigo: r.status, stdout: r.stdout, stderr: r.stderr };
};
const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "seo-"));
const archivo = (nombre, texto) => {
  const r = path.join(carpeta, nombre);
  fs.writeFileSync(r, texto);
  return r;
};

const TITULO = "Pan de masa madre paso a paso";
const BUSQUEDAS = ["cómo hacer pan de masa madre", "masa madre casera"];
const BUENA = `Aprende a hacer pan de masa madre en casa con harina, agua y sal, aunque nunca hayas horneado nada.

En este video
0:00 Lo que necesitas
0:45 Alimentar la masa madre
3:10 Amasar y formar
6:20 Hornear en olla

Recursos
Calendario de alimentación: https://ejemplo.invalido/calendario

Cada semana subo una receta de panadería casera.

#masamadre #pancasero`;
const ETIQUETAS = ["masa madre", "pan de masa madre", "pan casero", "masa madre casera", "como hacer masa madre", "pan artesanal"];

test("--help sale 0 en español; opción desconocida sale 2; --json es JSON válido", () => {
  const h = correr(["--help"]);
  assert.equal(h.codigo, 0);
  assert.match(h.stdout, /Uso:/);
  assert.match(h.stdout, /descripción/);
  assert.equal(correr(["--titulo", "x", "--descripcion", archivo("d0.txt", "hola"), "--nada"]).codigo, 2);
  assert.equal(correr(["--descripcion", archivo("d1.txt", "x")]).codigo, 2, "sin --titulo es error de uso");
  const j = correr(["--titulo", TITULO, "--descripcion", archivo("d2.txt", BUENA), "--etiquetas", archivo("e.txt", ETIQUETAS.join("\n")), "--busquedas", archivo("b.txt", BUSQUEDAS.join("\n")), "--json"]);
  assert.equal(j.codigo, 0, j.stdout + j.stderr);
  const r = JSON.parse(j.stdout);
  assert.equal(r.pasa, true);
  assert.equal(r.capitulos.cantidad, 4);
});

test("una descripción con <b> es error", () => {
  const r = revisar({ titulo: TITULO, descripcion: "Pan de masa madre <b>fácil</b>" });
  assert.equal(r.pasa, false);
  assert.ok(r.errores.some((e) => /«<» o «>»/.test(e)));
});

test("etiquetas que suman más de 500 caracteres es error", () => {
  const etiquetas = Array.from({ length: 14 }, (_, i) => `etiqueta larguísima número ${String(i).padStart(2, "0")} de pan`);
  const suma = etiquetas.reduce((s, e) => s + e.length, 0) + etiquetas.length - 1;
  assert.ok(suma > 500 && suma < 540, `suma ${suma}`);
  const r = revisar({ titulo: TITULO, descripcion: BUENA, etiquetas });
  assert.ok(r.errores.some((e) => /etiquetas suman/.test(e)));
});

test("61 hashtags es error y 5 es aviso", () => {
  const muchos = Array.from({ length: 61 }, (_, i) => `#tema${i}`).join(" ");
  assert.ok(revisar({ titulo: TITULO, descripcion: `Pan de masa madre.\n${muchos}` }).errores.some((e) => /hashtags/.test(e)));
  const cinco = revisar({ titulo: TITULO, descripcion: "Pan de masa madre.\n#a #b #c #d #e" });
  assert.equal(cinco.errores.filter((e) => /hashtags/.test(e)).length, 0);
  assert.ok(cinco.avisos.some((a) => /5 hashtags/.test(a)));
});

test("la búsqueda principal cubierta entre título y zona visible pasa; sin palabras arriba es error", () => {
  const ok = revisar({ titulo: TITULO, descripcion: "Te enseño a hacer tu primer pan en casa.", busquedas: [BUSQUEDAS[0]] });
  assert.ok(ok.cobertura[0].arriba >= 2 / 3, JSON.stringify(ok.cobertura[0]));
  assert.equal(ok.errores.length, 0, ok.errores.join("; "));
  const mal = revisar({ titulo: "Mi rutina de los domingos", descripcion: "Un domingo cualquiera en mi cocina.\n\n" + "x ".repeat(100) + "pan masa madre", busquedas: [BUSQUEDAS[0]] });
  assert.ok(mal.errores.some((e) => /búsqueda principal/.test(e)));
});

test("capítulos que no empiezan en 0:00 son error", () => {
  const d = "Pan de masa madre en casa.\n\n0:15 Ingredientes\n1:30 Amasar\n4:00 Hornear";
  const r = revisar({ titulo: TITULO, descripcion: d });
  assert.equal(r.capitulos.ok, false);
  assert.ok(r.errores.some((e) => /capítulos/.test(e)));
});

test("una descripción que abre con un enlace da aviso", () => {
  const r = revisar({ titulo: TITULO, descripcion: "https://ejemplo.invalido/curso\nPan de masa madre en casa." });
  assert.ok(r.avisos.some((a) => /abre con un enlace/.test(a)));
});

test("título de más de 100 caracteres es error y todo correcto sale 0", () => {
  assert.ok(revisar({ titulo: "a".repeat(101), descripcion: "Pan." }).errores.some((e) => /título/.test(e)));
  const r = revisar({ titulo: TITULO, descripcion: BUENA, etiquetas: ETIQUETAS, busquedas: BUSQUEDAS });
  assert.equal(r.pasa, true, r.errores.join("; "));
});
