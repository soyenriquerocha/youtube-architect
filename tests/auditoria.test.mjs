// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// auditoria.mjs (skill auditoria): ritmo, empaque, rendimiento, arranque sin ganchos, mínimo de videos y la tabla
// de YouTube Studio en español y en inglés. Ninguna prueba toca la red.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { analizar, leerDatos, leerFecha } from "../skills/auditoria/scripts/auditoria.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(RAIZ, "skills", "auditoria", "scripts", "auditoria.mjs");
const ES = path.join(RAIZ, "tests", "fixtures", "tabla-studio.csv");
const EN = path.join(RAIZ, "tests", "fixtures", "tabla-studio-en.csv");
const HOY = "2026-12-12";
const correr = (args, opciones = {}) => {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8", ...opciones });
  return { codigo: r.status, stdout: r.stdout, stderr: r.stderr };
};
const analizarArchivo = (ruta, extra = {}) => analizar(leerDatos(fs.readFileSync(ruta, "utf8")), { hoyMs: leerFecha(HOY), ...extra });
const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "auditoria-"));

// Arma datos de prueba: n videos con un título bueno, separados por los días que se pidan.
function serie(dias, { titulos = null, vistas = null } = {}) {
  let f = leerFecha("2026-06-01");
  const DIA = 86400000;
  return {
    consultado: null,
    videos: dias.map((d, i) => {
      f += d * DIA;
      return { titulo: titulos ? titulos[i % titulos.length] : `Germinar chiles en ${i + 3} días con una servilleta`, fecha: f, vistas: vistas ? vistas[i] : 1000 + (i % 3) * 50, duracion_s: 600, impresiones: null, ctr: null };
    }),
  };
}

test("--help sale 0 en español; opción desconocida sale 2; --json es JSON válido", () => {
  const h = correr(["--help"]);
  assert.equal(h.codigo, 0);
  assert.match(h.stdout, /Uso:/);
  assert.match(h.stdout, /canal/);
  assert.equal(correr(["analizar", "--datos", ES, "--nada"]).codigo, 2);
  assert.equal(correr(["borrar"]).codigo, 2);
  const j = correr(["analizar", "--datos", ES, "--hoy", HOY, "--json"]);
  assert.equal(j.codigo, 0, j.stderr);
  const r = JSON.parse(j.stdout);
  assert.equal(r.videos, 14);
  assert.equal(r.analizados, 12);
});

test("fechas cada 7 días: ritmo bien", () => {
  const r = analizar(serie(Array(12).fill(7)), { hoyMs: leerFecha(HOY) });
  assert.equal(r.frentes.ritmo.estado, "bien");
  assert.equal(r.frentes.ritmo.numero, 0);
  assert.equal(analizarArchivo(ES).frentes.ritmo.estado, "bien");
});

test("las mismas fechas con dos huecos de 30 días: ritmo urgente", () => {
  const dias = [7, 7, 7, 30, 7, 7, 7, 30, 7, 7, 7, 7];
  const r = analizar(serie(dias), { hoyMs: leerFecha(HOY) });
  assert.equal(r.frentes.ritmo.estado, "urgente", `variación ${r.frentes.ritmo.numero}`);
  assert.equal(r.frentes.ritmo.hueco_mas_largo, 30);
});

test("títulos sembrados malos: empaque urgente", () => {
  const malos = ["NUEVO VIDEO!!! NO CREERÁS LO QUE PASÓ!!!", "cosas", "hola a todos", "VLOG", "algo interesante y muy importante que pasó hoy en mi casa, no creerás lo que te voy a contar del jardín de mi abuela."];
  const r = analizar(serie(Array(12).fill(7), { titulos: malos }), { hoyMs: leerFecha(HOY) });
  assert.equal(r.frentes.empaque.estado, "urgente", `mediana ${r.frentes.empaque.numero}`);
});

test("un video con 3 veces la mediana sale en destacados", () => {
  const vistas = [1000, 1020, 980, 1010, 990, 3100, 1005, 995, 1015, 985, 1000, 1010];
  const r = analizar(serie(Array(12).fill(7), { vistas }), { hoyMs: leerFecha(HOY) });
  assert.equal(r.frentes.rendimiento.destacados.length, 1);
  assert.ok(r.frentes.rendimiento.destacados[0].empuje >= 3);
  assert.equal(r.frentes.rendimiento.estado, "bien");
  const fx = analizarArchivo(ES).frentes.rendimiento;
  assert.equal(fx.destacados[0].titulo, "Huerta con $500: lo que sí vale la pena");
});

test("un tercio de hundidos o más: rendimiento urgente", () => {
  const vistas = [1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 300, 300, 300, 300];
  const r = analizar(serie(Array(12).fill(7), { vistas }), { hoyMs: leerFecha(HOY) });
  assert.equal(r.frentes.rendimiento.estado, "urgente");
});

test("sin --ganchos el frente arranque dice falta; con ganchos lo mide", () => {
  const r = analizarArchivo(ES);
  assert.equal(r.frentes.arranque.estado, "falta");
  assert.equal(r.frentes.retencion.estado, "falta");
  const g = path.join(carpeta, "ganchos.txt");
  fs.writeFileSync(g, "¿Sabes por qué el 80% de tus jitomates se rajan antes de madurar? Te enseño a evitarlo en 3 pasos.\n\nHola a todos, bienvenidos a mi canal, hoy les traigo un video.\n\n¿Por qué tu albahaca se seca en una semana? Pierdes la planta por un error de riego.\n\nCuidado: este error con la composta te cuesta 2 meses de cosecha.\n");
  const j = JSON.parse(correr(["analizar", "--datos", ES, "--ganchos", g, "--hoy", HOY, "--json"]).stdout);
  assert.equal(j.frentes.arranque.ganchos.length, 4);
  assert.notEqual(j.frentes.arranque.estado, "falta");
});

test("con 5 videos sale 1", () => {
  const corto = path.join(carpeta, "cinco.csv");
  fs.writeFileSync(corto, fs.readFileSync(ES, "utf8").split("\n").slice(0, 7).join("\n"));
  const r = correr(["analizar", "--datos", corto, "--hoy", HOY]);
  assert.equal(r.codigo, 1);
  assert.match(r.stderr, /al menos 8/);
});

test("el CSV con encabezados en inglés da lo mismo que en español", () => {
  const a = analizarArchivo(ES);
  const b = analizarArchivo(EN);
  for (const k of ["empaque", "ritmo", "rendimiento"]) {
    assert.equal(b.frentes[k].estado, a.frentes[k].estado, k);
    assert.deepEqual(b.frentes[k].numero, a.frentes[k].numero, k);
  }
  assert.equal(a.frentes.empaque.titulos[0].ctr, 5.3);
});

test("traer --offline no llama a la red y sale 1; llave sin .env sale 1", () => {
  const r = correr(["traer", "--canal", "@huertaenazotea", "--offline"]);
  assert.equal(r.codigo, 1);
  assert.match(r.stderr, /sin red/);
  const env = { ...process.env };
  delete env.YOUTUBE_API_KEY;
  assert.equal(correr(["llave"], { cwd: fs.mkdtempSync(path.join(os.tmpdir(), "sin-")), env }).codigo, 1);
});

test("sin subcomando sale 2 con «falta el subcomando»", () => {
  const r = correr([]);
  assert.equal(r.codigo, 2);
  assert.match(r.stderr, /falta el subcomando/);
});
