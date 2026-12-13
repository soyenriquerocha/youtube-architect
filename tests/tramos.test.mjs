// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// tramos.mjs (skill shorts): el tramo redondo sembrado sale primero, ningún tramo abre con anáfora, no se enciman,
// --max cambia la selección, una charla floja de 40 s sale 1 y todos caen entre --min y --max.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(RAIZ, "skills", "shorts", "scripts", "tramos.mjs");
const FIX = path.join(RAIZ, "tests", "fixtures", "entrevista.srt");
const correr = (args) => {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8" });
  return { codigo: r.status, stdout: r.stdout, stderr: r.stderr };
};
const json = (args) => {
  const r = correr([...args, "--json"]);
  return { ...r, datos: r.stdout ? JSON.parse(r.stdout) : null };
};
const normal = (t) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

test("--help sale 0 en español; opción desconocida sale 2; --json es JSON válido", () => {
  const h = correr(["--help"]);
  assert.equal(h.codigo, 0);
  assert.match(h.stdout, /Uso:/);
  assert.match(h.stdout, /transcripción/);
  assert.equal(correr([FIX, "--nada"]).codigo, 2);
  assert.equal(correr([FIX, "--max", "200"]).codigo, 2, "más de 180 s no es Short");
  assert.equal(correr([]).codigo, 2);
  const r = json([FIX]);
  assert.equal(r.codigo, 0, r.stderr);
  assert.ok(Array.isArray(r.datos.tramos));
});

test("el tramo redondo sembrado (0:37 a 1:05) sale primero", () => {
  const { datos } = json([FIX]);
  const t = datos.tramos[0];
  assert.equal(t.inicio, 37);
  assert.equal(t.fin, 65.5);
  assert.match(t.texto, /^¿Sabes por qué/);
  assert.equal(t.criterios.abre_sola, 1);
  assert.equal(t.criterios.giro, 1);
  assert.equal(t.criterios.cierra, 1);
  assert.ok(t.puntaje >= 50);
});

test("ningún tramo empieza con «pero» o «entonces»", () => {
  for (const t of json([FIX, "--top", "4", "--max", "60"]).datos.tramos) {
    assert.doesNotMatch(normal(t.texto), /^(pero|entonces)\b/);
  }
});

test("no hay dos tramos encimados más de 30 %", () => {
  const ts = json([FIX, "--max", "60", "--min", "15"]).datos.tramos;
  for (let i = 0; i < ts.length; i++) {
    for (let j = i + 1; j < ts.length; j++) {
      const comun = Math.min(ts[i].fin, ts[j].fin) - Math.max(ts[i].inicio, ts[j].inicio);
      if (comun > 0) assert.ok(comun / Math.min(ts[i].duracion, ts[j].duracion) <= 0.3);
    }
  }
});

test("--max 20 cambia la selección", () => {
  const antes = json([FIX]).datos.tramos.map((t) => `${t.inicio}-${t.fin}`);
  const r = json([FIX, "--min", "10", "--max", "20"]);
  const despues = (r.datos?.tramos || []).map((t) => `${t.inicio}-${t.fin}`);
  assert.notDeepEqual(despues, antes);
});

test("todos los tramos caen entre --min y --max", () => {
  for (const [min, max] of [[18, 45], [12, 30]]) {
    const r = json([FIX, "--min", String(min), "--max", String(max)]);
    for (const t of r.datos?.tramos || []) assert.ok(t.duracion >= min && t.duracion <= max, `${t.duracion} fuera de ${min}-${max}`);
  }
});

test("una charla floja de 40 s en total sale 1", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "tramos-"));
  const srt = [
    "1\n00:00:00,000 --> 00:00:09,000\ny entonces pues ahí estábamos con eso de lo que les decía antes y\n",
    "2\n00:00:12,000 --> 00:00:21,000\npero también eso otro que ya habíamos visto en la parte de atrás y\n",
    "3\n00:00:24,000 --> 00:00:33,000\nentonces eso mismo como dije hace rato pasa con lo demás y con todo lo de\n",
    "4\n00:00:35,000 --> 00:00:40,000\nademás de lo que ya vimos\n",
  ].join("\n");
  const ruta = path.join(d, "floja.srt");
  fs.writeFileSync(ruta, srt);
  assert.equal(correr([ruta]).codigo, 1);
});

test("una transcripción que no existe sale 1", () => {
  assert.equal(correr([path.join(os.tmpdir(), "no-existe-nunca.srt")]).codigo, 1);
});
