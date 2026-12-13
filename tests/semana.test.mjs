// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// semana.mjs (skill plan-semanal): cabe o no cabe con margen, dependencias, largos, plan B, costos y avisos.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { revisar } from "../skills/plan-semanal/scripts/semana.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(RAIZ, "skills", "plan-semanal", "scripts", "semana.mjs");
const PLAN = path.join(RAIZ, "tests", "fixtures", "plan.json");
const plan = () => JSON.parse(fs.readFileSync(PLAN, "utf8"));
const correr = (args) => {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8" });
  return { codigo: r.status, stdout: r.stdout, stderr: r.stderr };
};
const tmp = (nombre, datos) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "semana-"));
  const r = path.join(d, nombre);
  fs.writeFileSync(r, JSON.stringify(datos));
  return r;
};

test("--help sale 0 en español; opción desconocida sale 2; --json es JSON válido", () => {
  const h = correr(["--help"]);
  assert.equal(h.codigo, 0);
  assert.match(h.stdout, /Uso:/);
  assert.match(h.stdout, /horas/);
  assert.equal(correr([PLAN, "--horas", "13", "--nada"]).codigo, 2);
  assert.equal(correr([PLAN]).codigo, 2, "sin --horas es error de uso");
  const j = correr([PLAN, "--horas", "13", "--json"]);
  assert.equal(j.codigo, 0);
  assert.equal(JSON.parse(j.stdout).horas_plan, 11);
});

test("11 horas de plan: con 12 no cabe (10.2) y con 13 sí (11.05)", () => {
  const r12 = revisar(plan(), { horas: 12 });
  assert.equal(r12.horas_plan, 11);
  assert.equal(r12.horas_disponibles, 10.2);
  assert.equal(r12.cabe, false);
  const r13 = revisar(plan(), { horas: 13 });
  assert.equal(r13.horas_disponibles, 11.05);
  assert.equal(r13.cabe, true);
  assert.equal(correr([PLAN, "--horas", "12"]).codigo, 1);
  assert.equal(correr([PLAN, "--horas", "13"]).codigo, 0);
});

test("un derivado antes de su largo es error", () => {
  const p = plan();
  p.piezas[1].dia = "lunes";
  const r = revisar(p, { horas: 20 });
  assert.equal(r.cabe, false);
  assert.ok(r.errores.some((e) => /va antes/.test(e)));
});

test("dos largos: con 12 horas es error y con 24 pasa", () => {
  const dos = { piezas: [
    { pieza: "A", tipo: "largo", dia: "lunes", prioridad: 1 },
    { pieza: "B", tipo: "largo", dia: "jueves", prioridad: 2 },
  ] };
  assert.ok(revisar(dos, { horas: 12, topeDia: 10 }).errores.some((e) => /largos/.test(e)));
  const r = revisar(dos, { horas: 24, topeDia: 10 });
  assert.equal(r.cabe, true, r.errores.join("; "));
});

test("el plan B de 12 horas no incluye el largo y lo dice", () => {
  const r = revisar(plan(), { horas: 12 });
  assert.equal(r.plan_b.horas_tope, 6);
  assert.ok(!r.plan_b.piezas.includes("Video: mi huerta en la azotea"));
  assert.ok(!r.plan_b.piezas.includes("Short: el error del riego"), "un derivado no entra sin su largo");
  assert.ok(r.plan_b.piezas.includes("Encuesta: qué sembramos después"));
  assert.ok(r.avisos.some((a) => /plan B no incluye el video largo/.test(a)));
});

test("--costos cambia el total", () => {
  const costos = tmp("costos.json", { largo: 6 });
  const j = JSON.parse(correr([PLAN, "--horas", "13", "--costos", costos, "--json"]).stdout);
  assert.equal(j.horas_plan, 8);
});

test("una pieza terminar sin horas sale 2", () => {
  const p = plan();
  p.piezas.push({ pieza: "Video a medio editar", tipo: "terminar", dia: "lunes", prioridad: 5 });
  assert.equal(correr([tmp("plan.json", p), "--horas", "20"]).codigo, 2);
});

test("un día con 6 horas da aviso, no error", () => {
  const p = { piezas: [
    { pieza: "Terminar edición", tipo: "terminar", dia: "sábado", prioridad: 1, horas: 6 },
  ] };
  const r = revisar(p, { horas: 10 });
  assert.equal(r.cabe, true);
  assert.ok(r.avisos.some((a) => /sabado suma 6/.test(a)));
});

test("debe haber exactamente una prioridad 1", () => {
  const p = plan();
  p.piezas[3].prioridad = 1;
  assert.ok(revisar(p, { horas: 20 }).errores.some((e) => /prioridad 1/.test(e)));
});

test("con 11 horas cabe un largo y sus derivados; con 10 no (9 h > 10 × 0.85)", () => {
  const plan = { piezas: [{ pieza: "Largo", tipo: "largo", dias: ["lunes", "miercoles", "jueves"], prioridad: 1 }] };
  assert.equal(revisar(plan, { horas: 11 }).cabe, true);
  assert.equal(revisar(plan, { horas: 10 }).cabe, false);
});

test("un largo repartido en varios días no dispara el aviso del tope diario y la dependencia mira su último día", () => {
  const plan = { piezas: [
    { pieza: "Largo", tipo: "largo", dias: ["lunes", "martes", "miercoles"], prioridad: 1 },
    { pieza: "Short", tipo: "short-derivado", dia: "jueves", prioridad: 2, depende_de: "Largo" },
  ] };
  const r = revisar(plan, { horas: 12 });
  assert.equal(r.cabe, true, r.errores.join("; "));
  assert.equal(r.avisos.filter((a) => /suma/.test(a)).length, 0, r.avisos.join("; "));
  assert.equal(r.por_dia.lunes, 3);
  const antes = revisar({ piezas: [plan.piezas[0], { ...plan.piezas[1], dia: "martes" }] }, { horas: 12 });
  assert.ok(antes.errores.some((e) => /va antes/.test(e)), "el short no puede salir antes de que el largo termine");
  const unDia = revisar({ piezas: [{ pieza: "Largo", tipo: "largo", dia: "martes", prioridad: 1 }] }, { horas: 12 });
  assert.ok(unDia.avisos.some((a) => /reparte el largo/.test(a)));
});

test("camino quincenal con 6 horas: el largo partido en dos piezas «terminar» cabe cada semana", () => {
  const semanaA = { piezas: [{ pieza: "Largo: guion y grabación", tipo: "terminar", horas: 4, dias: ["martes", "jueves"], prioridad: 1 }] };
  const semanaB = { piezas: [{ pieza: "Largo: edición y empaque", tipo: "terminar", horas: 5, dias: ["lunes", "miercoles"], prioridad: 1 }] };
  assert.equal(revisar(semanaA, { horas: 6 }).cabe, true);
  assert.equal(revisar(semanaB, { horas: 6 }).cabe, true);
  assert.equal(revisar({ piezas: [{ pieza: "Largo", tipo: "largo", dia: "martes", prioridad: 1 }] }, { horas: 6 }).cabe, false);
});

test("el ejemplo de references/costos.md: con 6 h la semana A deja lugar para un extra y la semana B no", () => {
  const A = { pieza: "Largo: guion y grabación", tipo: "terminar", horas: 4, dias: ["martes", "jueves"], prioridad: 1 };
  const B = { pieza: "Largo: edición y empaque", tipo: "terminar", horas: 5, dias: ["lunes", "miercoles"], prioridad: 1 };
  const shortPrevio = { pieza: "Short del largo anterior", tipo: "short-nuevo", horas: 0.75, dia: "viernes", prioridad: 2 };
  const comunidad = { pieza: "Encuesta", tipo: "comunidad", dia: "viernes", prioridad: 2 };
  assert.equal(revisar({ piezas: [A] }, { horas: 6 }).cabe, true);
  assert.equal(revisar({ piezas: [B] }, { horas: 6 }).cabe, true);
  assert.equal(revisar({ piezas: [A, shortPrevio] }, { horas: 6 }).cabe, true, "4 + 0.75 = 4.75 ≤ 5.1");
  assert.equal(revisar({ piezas: [A, comunidad] }, { horas: 6 }).cabe, true, "4 + 0.5 = 4.5 ≤ 5.1");
  assert.equal(revisar({ piezas: [B, { ...shortPrevio }] }, { horas: 6 }).cabe, false, "5 + 0.75 = 5.75 > 5.1");
  assert.equal(revisar({ piezas: [B, comunidad] }, { horas: 6 }).cabe, false, "5 + 0.5 = 5.5 > 5.1");
});

test("el consejo de la entrevista: con 5 h la semana B no cabe y tres semanas de 3 h sí", () => {
  const B = { pieza: "Largo: edición y empaque", tipo: "terminar", horas: 5, dias: ["lunes", "miercoles"], prioridad: 1 };
  const tercio = { pieza: "Largo: una de tres partes", tipo: "terminar", horas: 3, dias: ["martes", "jueves"], prioridad: 1 };
  assert.equal(revisar({ piezas: [B] }, { horas: 5 }).cabe, false, "5 > 4.25");
  assert.equal(revisar({ piezas: [tercio] }, { horas: 5 }).cabe, true);
  assert.equal(revisar({ piezas: [tercio] }, { horas: 4 }).cabe, true, "3 ≤ 3.4");
});
