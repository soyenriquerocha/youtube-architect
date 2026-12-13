// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// capitulos.mjs (skill capitulos): propone cortes de tema cerca de los cambios sembrados y valida las reglas de
// YouTube (una por una) y las nuestras.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { proponer, validar } from "../skills/capitulos/scripts/capitulos.mjs";
import { leerTranscripcion, cargarLexico } from "../skills/capitulos/scripts/comun.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(RAIZ, "skills", "capitulos", "scripts", "capitulos.mjs");
const FIX = (n) => path.join(RAIZ, "tests", "fixtures", n);
const correr = (args) => {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8" });
  return { codigo: r.status, stdout: r.stdout, stderr: r.stderr };
};
const lexico = cargarLexico();
const tmp = (nombre, texto) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "capitulos-"));
  const f = path.join(d, nombre);
  fs.writeFileSync(f, texto);
  return f;
};
const BUENA = "0:00 Tomates en el balcón\n0:57 La bici a punto\n1:52 Presupuesto del mes\n";

test("--help sale 0 en español; opción y subcomando desconocidos salen 2; --json es JSON válido", () => {
  const h = correr(["--help"]);
  assert.equal(h.codigo, 0);
  assert.match(h.stdout, /Uso:/);
  assert.equal(correr(["proponer", FIX("cortes-demo.srt"), "--nada"]).codigo, 2);
  assert.equal(correr(["resumir", FIX("cortes-demo.srt")]).codigo, 2);
  assert.equal(correr([]).codigo, 2);
  const j = correr(["proponer", FIX("cortes-demo.srt"), "--json"]);
  assert.equal(j.codigo, 0);
  assert.doesNotThrow(() => JSON.parse(j.stdout));
});

for (const archivo of ["cortes-demo.srt", "cortes-demo.vtt", "cortes-demo.whisper.json"]) {
  test(`${archivo}: propone un corte a ±15 s de cada cambio de tema y el primero es 0:00`, () => {
    const t = leerTranscripcion(FIX(archivo));
    const cambios = t.segmentos.filter((s) => /^(Ahora hablemos|Por último)/.test(s.texto.trim())).map((s) => s.ini);
    assert.equal(cambios.length, 2);
    const r = proponer(t, { lexico });
    assert.equal(r.ok, true);
    assert.equal(r.capitulos[0].inicio, 0);
    assert.equal(r.capitulos[0].tiempo, "0:00");
    for (const c of cambios) assert.ok(r.capitulos.some((x) => Math.abs(x.inicio - c) <= 15), `nada cerca de ${c}`);
    for (const c of r.capitulos) {
      assert.ok(c.palabras_clave.length > 0 && c.palabras_clave.length <= 4);
      assert.ok(c.texto_inicio.length > 0);
    }
  });
}

test("--cuantos 3 devuelve 3 y se respeta el mínimo entre capítulos", () => {
  const r = proponer(leerTranscripcion(FIX("cortes-demo.whisper.json")), { lexico, cuantos: 3 });
  assert.equal(r.capitulos.length, 3);
  for (let i = 1; i < r.capitulos.length; i++) assert.ok(r.capitulos[i].inicio - r.capitulos[i - 1].inicio >= 40);
});

test("un video de menos de 2 minutos no lleva capítulos (salida 1)", () => {
  const corto = tmp("corto.srt", "1\n00:00:00,000 --> 00:00:30,000\nUna charla muy corta.\n\n2\n00:00:31,000 --> 00:01:10,000\nY se acaba enseguida.\n");
  const c = correr(["proponer", corto, "--json"]);
  assert.equal(c.codigo, 1);
  assert.match(JSON.parse(c.stdout).motivo, /muy corto/);
});

test("validar: una lista correcta sale 0", () => {
  const r = validar(BUENA, { duracion: 162, lexico });
  assert.equal(r.ok, true, JSON.stringify(r.errores));
  assert.equal(correr(["validar", tmp("ok.txt", BUENA), "--duracion", "2:42"]).codigo, 0);
});

test("validar rechaza por separado cada regla de YouTube", () => {
  const casos = {
    "no empieza en 0:00": "0:05 Inicio del video\n1:00 La segunda parte\n2:00 La tercera parte\n",
    "solo 2": "0:00 Inicio del video\n1:00 La segunda parte\n",
    "desordenados": "0:00 Inicio del video\n2:00 La segunda parte\n1:00 La tercera parte\n",
    "capítulo de 6 s": "0:00 Inicio del video\n0:06 La segunda parte\n1:00 La tercera parte\n",
    "último después del final": "0:00 Inicio del video\n1:00 La segunda parte\n3:30 La tercera parte\n",
  };
  for (const [nombre, texto] of Object.entries(casos)) {
    const r = validar(texto, { duracion: 180, lexico });
    assert.equal(r.ok, false, nombre);
    assert.ok(r.errores.length >= 1, nombre);
    assert.equal(correr(["validar", tmp("malo.txt", texto), "--duracion", "3:00"]).codigo, 1, nombre);
  }
});

test("validar avisa nombre de 8 palabras y dos nombres casi iguales, sin bloquear", () => {
  const texto = "0:00 Cómo empecé a sembrar tomates en mi pequeño balcón\n1:00 Riego de tomates\n2:00 Riego de los tomates\n";
  const r = validar(texto, { duracion: 180, lexico });
  assert.equal(r.ok, true);
  assert.ok(r.avisos.some((a) => a.id === "nombre-palabras"));
  assert.ok(r.avisos.some((a) => a.id === "fundir"));
});

test("validar: renglón sin tiempo es error de formato", () => {
  const r = validar("0:00 Inicio del video\nsin tiempo aquí\n1:00 Segunda parte\n2:00 Tercera parte\n", { lexico });
  assert.ok(r.errores.some((e) => e.id === "formato"));
});
