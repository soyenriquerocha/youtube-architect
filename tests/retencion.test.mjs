// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// retencion.mjs (skill retencion): la misma curva en español (con «;» y coma decimal) y en inglés (con columna
// relativa) da el mismo diagnóstico; caída sembrada en el 40 %, regreso en el 62 %, base, duración y transcripción.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { leerCurva, diagnosticar } from "../skills/retencion/scripts/retencion.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(RAIZ, "skills", "retencion", "scripts", "retencion.mjs");
const FIX = (n) => path.join(RAIZ, "tests", "fixtures", n);
const ES = FIX("retencion-es.csv");
const EN = FIX("retencion-en.csv");
const correr = (args) => {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8" });
  return { codigo: r.status, stdout: r.stdout, stderr: r.stderr };
};
const json = (args) => {
  const c = correr([...args, "--json"]);
  assert.equal(c.codigo, 0, c.stderr);
  return JSON.parse(c.stdout);
};

test("--help sale 0 en español; opción desconocida sale 2; --json es JSON válido", () => {
  const h = correr(["--help"]);
  assert.equal(h.codigo, 0);
  assert.match(h.stdout, /Uso:/);
  assert.equal(correr([ES, "--nada"]).codigo, 2);
  assert.equal(correr([ES, "--base", "140"]).codigo, 2);
  assert.equal(correr([ES, "--duracion", "diez"]).codigo, 2);
  assert.doesNotThrow(() => json([ES]));
});

test("los dos exports (español e inglés) dan el mismo diagnóstico", () => {
  const a = json([ES, "--duracion", "10:00"]);
  const b = json([EN, "--duracion", "10:00"]);
  for (const k of ["gancho", "caidas", "regresos", "desgaste", "salida", "palanca"]) assert.deepEqual(a[k], b[k], k);
  assert.equal(a.puntos, 50);
});

test("la columna «relativa» se ignora", () => {
  const b = json([EN]);
  assert.match(b.columnas.retencion, /absolute/i);
  assert.doesNotMatch(b.columnas.retencion, /relativ/i);
});

test("la caída sembrada en el 40 % aparece primera y la palanca apunta ahí", () => {
  const r = json([ES, "--duracion", "10:00"]);
  const c = r.caidas[0];
  assert.ok(c.inicio <= 240 && c.fin >= 240, `de ${c.inicio} a ${c.fin}`);
  assert.ok(Math.abs(c.inicio - 240) <= 15);
  assert.equal(r.palanca.lectura, "caidas");
});

test("el regreso sembrado en el 62 % sale en regresos y no baja el desgaste", () => {
  const r = json([EN]);
  assert.equal(r.regresos.length, 1);
  assert.equal(r.regresos[0].en, 62);
  assert.ok(r.regresos[0].sube >= 1);
  // Misma curva con el regreso aplanado (sin subida): el desgaste no cambia.
  const curva = leerCurva(fs.readFileSync(EN, "utf8"));
  const k = curva.x.indexOf(62);
  const plana = { ...curva, v: curva.v.map((y, i) => (i >= k ? y - (curva.v[k] - curva.v[k - 1]) : y)) };
  assert.equal(diagnosticar(plana).desgaste.puntos_por_10pct, r.desgaste.puntos_por_10pct);
});

test("con --duracion los puntos salen en segundos; sin ella, en porcentaje y con «falta»", () => {
  const s = json([ES, "--duracion", "10:00"]);
  assert.equal(s.gancho.unidad, "s");
  assert.deepEqual(s.falta, []);
  assert.ok(s.gancho.a_los_30s !== null);
  const p = json([ES]);
  assert.equal(p.gancho.unidad, "%");
  assert.deepEqual(p.falta, ["duracion"]);
  assert.equal(p.gancho.a_los_30s, null);
  assert.ok(Math.abs(s.gancho.asienta_en - (p.gancho.asienta_en / 100) * 600) < 0.5);
});

test("--base cambia el veredicto del gancho y dice contra qué se comparó", () => {
  const sin = json([ES]);
  assert.equal(sin.gancho.veredicto, "flojo");
  assert.equal(sin.gancho.contra.tipo, "valores de partida");
  const con = json([ES, "--base", "60"]);
  assert.equal(con.gancho.veredicto, "firme");
  assert.equal(con.gancho.contra.tipo, "tu normal");
  assert.equal(json([ES, "--base", "90"]).gancho.veredicto, "roto");
});

test("con --transcripcion cada caída trae lo que se decía", () => {
  const r = json([ES, "--duracion", "2:42", "--transcripcion", FIX("cortes-demo.srt")]);
  assert.ok(r.caidas.length >= 1);
  for (const c of r.caidas) assert.equal(typeof c.se_decia, "string");
  assert.ok(r.caidas[0].se_decia.length > 0);
});

test("la salida del final se nota en la curva sembrada", () => {
  const r = json([ES]);
  assert.equal(r.salida.se_nota, true);
  assert.ok(r.salida.pierde > r.salida.predicho);
});

test("12 puntos → salida 1; CSV ilegible → salida 1", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "retencion-"));
  const pocos = path.join(d, "pocos.csv");
  fs.writeFileSync(pocos, "Posición del video (%),Retención absoluta de la audiencia (%)\n" + Array.from({ length: 12 }, (_, i) => `${i * 8},${100 - i * 3}`).join("\n") + "\n");
  const c = correr([pocos]);
  assert.equal(c.codigo, 1);
  assert.match(c.stderr, /pocos puntos/);
  const basura = path.join(d, "basura.csv");
  fs.writeFileSync(basura, "hola\nesto no es un export\n");
  assert.equal(correr([basura]).codigo, 1);
});

test("retención de 0 a 1 y posición como tiempo también se leen", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "retencion-"));
  const f = path.join(d, "tiempo.csv");
  const filas = Array.from({ length: 30 }, (_, i) => `${Math.floor((i * 20) / 60)}:${String((i * 20) % 60).padStart(2, "0")},${(1 - Math.min(i, 4) * 0.08 - i * 0.004).toFixed(3)}`);
  fs.writeFileSync(f, "Tiempo del video,Retención de la audiencia\n" + filas.join("\n") + "\n");
  const r = json([f]);
  assert.equal(r.gancho.unidad, "s");
  assert.ok(r.gancho.queda > 1 && r.gancho.queda <= 100);
});

test("una curva de goteo parejo (21 puntos, pasos gruesos) no reporta caídas: «ninguna destaca»", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "retencion-"));
  const filas = ["Posición del video (%);Retención absoluta de la audiencia (%)"];
  for (let k = 0; k <= 20; k++) filas.push(`${k * 5};${(k === 0 ? 100 : 70 - (k - 1) * 2).toString().replace(".", ",")}`);
  const f = path.join(d, "lineal.csv");
  fs.writeFileSync(f, filas.join("\n") + "\n");
  const r = json([f, "--duracion", "10:00"]);
  assert.equal(r.caidas.length, 0, JSON.stringify(r.caidas));
  assert.notEqual(r.palanca.lectura, "caidas");
  assert.match(correr([f, "--duracion", "10:00"]).stdout, /ninguna destaca/);
});
