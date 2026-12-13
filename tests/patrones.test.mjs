// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// patrones.mjs (skill evolucionar): mínimo de videos, umbral del 20 %, bandas de confianza, sin_dato y coma decimal.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { analizar, leerCsv, numero, mediana } from "../skills/evolucionar/scripts/patrones.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(RAIZ, "skills", "evolucionar", "scripts", "patrones.mjs");
const CAB = "fecha_publicacion,video,titulo,formato,duracion_s,gancho_tipo,titulo_forma,ctr_pct,retencion_30s_pct,retencion_gancho_pct,apv_pct,vistas_7d,fuente,carpeta";
const correr = (args) => {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8" });
  return { codigo: r.status, stdout: r.stdout, stderr: r.stderr };
};
const libro = (filas) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "patrones-"));
  const r = path.join(d, "videos.csv");
  fs.writeFileSync(r, [CAB, ...filas].join("\n") + "\n");
  return r;
};
// fila(video, gancho, retención 30 s, formato, duración)
const fila = (v, g, ret, f = "largo", dur = 600) => `2026-11-0${(v % 9) + 1},v${v},Título ${v},${f},${dur},${g},pregunta,4,${ret},,,,export,trabajo/x`;

test("--help sale 0 en español; opción desconocida sale 2; métrica rara sale 2", () => {
  const h = correr(["--help"]);
  assert.equal(h.codigo, 0);
  assert.match(h.stdout, /Uso:/);
  assert.equal(correr(["--nada"]).codigo, 2);
  assert.equal(correr(["--libro", "x.csv", "--metrica", "likes"]).codigo, 2);
});

test("con 2 videos con dato no hay patrón: sale 1 y dice cuántos faltan", () => {
  const r = correr(["--libro", libro([fila(1, "error-propio", 60), fila(2, "pregunta", 40)]), "--metrica", "retencion_30s_pct", "--json"]);
  assert.equal(r.codigo, 1);
  const j = JSON.parse(r.stdout);
  assert.equal(j.ok, false);
  assert.equal(j.faltan, 1);
});

test("8 videos donde los 3 de error-propio rinden 30 % más: un patrón con confianza media", () => {
  const filas = [
    fila(1, "error-propio", 65), fila(2, "error-propio", 65), fila(3, "error-propio", 65),
    fila(4, "pregunta", 50), fila(5, "pregunta", 50), fila(6, "dato", 50), fila(7, "dato", 50), fila(8, "promesa", 50),
  ];
  const r = correr(["--libro", libro(filas), "--metrica", "retencion_30s_pct", "--rasgos", "gancho_tipo", "--json"]);
  assert.equal(r.codigo, 0, r.stderr);
  const j = JSON.parse(r.stdout);
  assert.equal(j.confianza, "media");
  const p = j.patrones.filter((x) => x.valor === "error-propio");
  assert.equal(p.length, 1);
  assert.equal(p[0].sentido, "arriba");
  assert.equal(p[0].diferencia_pct, 30);
  assert.equal(p[0].confianza, "media");
});

test("una diferencia del 10 % no es patrón", () => {
  const filas = [fila(1, "a", 55), fila(2, "a", 55), fila(3, "b", 50), fila(4, "b", 50), fila(5, "c", 50)];
  const r = analizar(leerCsv([CAB, ...filas].join("\n")), "retencion_30s_pct", ["gancho_tipo"]);
  assert.equal(r.ok, true);
  assert.equal(r.patrones.length, 0);
  assert.equal(r.confianza, "baja");
});

test("los videos sin la métrica van a sin_dato y no cuentan", () => {
  const filas = [fila(1, "a", 60), fila(2, "a", 60), fila(3, "b", 40), fila(4, "b", ""), fila(5, "b", 40)];
  const r = analizar(leerCsv([CAB, ...filas].join("\n")), "retencion_30s_pct", ["gancho_tipo"]);
  assert.deepEqual(r.sin_dato, ["v4"]);
  assert.equal(r.videos_con_dato, 4);
});

test("coma decimal y punto y coma se leen bien; cubo de duración y día salen solos", () => {
  const csv = [
    CAB.replaceAll(",", ";"),
    "2026-11-05;v1;T1;largo;250;a;p;4;\"61,5\";;;;export;x",
    "2026-11-12;v2;T2;largo;280;a;p;4;61,5;;;;export;x",
    "2026-11-13;v3;T3;largo;700;b;p;4;40,0;;;;export;x",
    "2026-11-20;v4;T4;largo;720;b;p;4;40;;;;export;x",
  ].join("\n");
  const filas = leerCsv(csv);
  assert.equal(numero(filas[0].retencion_30s_pct), 61.5);
  assert.equal(numero("1.234,5"), 1234.5);
  assert.equal(numero("31.5 %"), 31.5);
  assert.equal(mediana([3, 1, 2, 10]), 2.5);
  const r = analizar(filas, "retencion_30s_pct", ["cubo_duracion", "dia"]);
  assert.ok(r.patrones.some((p) => p.rasgo === "cubo_duracion" && p.valor === "<5" && p.sentido === "arriba"));
  assert.ok(r.patrones.some((p) => p.rasgo === "dia" && p.valor === "jueves"));
});

test("12 videos con dato dan confianza alta", () => {
  const filas = Array.from({ length: 12 }, (_, i) => fila(i + 1, i < 4 ? "a" : "b", i < 4 ? 70 : 50));
  const r = analizar(leerCsv([CAB, ...filas].join("\n")), "retencion_30s_pct", ["gancho_tipo"]);
  assert.equal(r.confianza, "alta");
});
