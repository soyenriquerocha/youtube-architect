// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// referentes.mjs (skill referentes), sin red: destacados contra la mediana de su propio canal, cortos y recientes
// apartados, canales chicos saltados, datos viejos, llave sin imprimir y llamadas con la llave en el encabezado.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { analizar, traer, normalizarCanal, leerCanales, planDeLlamadas } from "../skills/referentes/scripts/referentes.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(RAIZ, "skills", "referentes", "scripts", "referentes.mjs");
const DATOS = path.join(RAIZ, "tests", "fixtures", "canales.json");
const datos = () => JSON.parse(fs.readFileSync(DATOS, "utf8"));
const LIMPIO = { ...process.env };
delete LIMPIO.YOUTUBE_API_KEY;
const correr = (args, opciones = {}) => {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8", env: { ...LIMPIO, ARQ_SIN_RED: "1" }, ...opciones });
  return { codigo: r.status, stdout: r.stdout, stderr: r.stderr };
};

test("--help sale 0 en español; opción y subcomando desconocidos salen 2; --json es JSON válido", () => {
  const h = correr(["--help"]);
  assert.equal(h.codigo, 0);
  assert.match(h.stdout, /Uso:/);
  assert.equal(correr(["analizar", "--datos", DATOS, "--nada"]).codigo, 2);
  assert.equal(correr(["buscar"]).codigo, 2);
  assert.equal(correr(["traer"]).codigo, 2);
  const j = correr(["analizar", "--datos", DATOS, "--json"]);
  assert.equal(j.codigo, 0);
  assert.doesNotThrow(() => JSON.parse(j.stdout));
});

test("el canal de 5 videos se salta y se reporta; los 2 destacados salen primero", () => {
  const r = analizar(datos(), { hoy: "2026-12-05" });
  assert.equal(r.saltados.length, 1);
  assert.match(r.saltados[0].canal, /Huerta/);
  assert.equal(r.canales.length, 2);
  assert.equal(r.destacados.length, 2);
  assert.ok(r.destacados[0].empuje >= r.destacados[1].empuje);
  assert.ok(r.destacados.every((v) => /Cocina/.test(v.canal) && v.empuje >= 2.5));
  assert.equal(r.usar_conteos, true);
});

test("un video de 45 s queda fuera, uno de 120 s es «quiza-corto» y uno de hace 3 días queda fuera", () => {
  const r = analizar(datos(), { hoy: "2026-12-05" });
  const movil = r.canales.find((c) => /Muévete/.test(c.canal));
  assert.equal(movil.apartados.cortos, 1);
  assert.equal(movil.apartados.quiza_cortos, 1);
  assert.equal(movil.apartados.recientes, 1);
  assert.equal(movil.videos_utiles, 9);
  const solo = analizar(datos(), { hoy: "2026-12-05", cortos: "solo", minVideos: 1 });
  const clases = solo.destacados.map((v) => v.clase);
  assert.ok(clases.every((c) => c !== "largo"));
});

test("--minimo 5 deja 0 o 1 destacados", () => {
  const r = analizar(datos(), { hoy: "2026-12-05", minimo: 5 });
  assert.ok(r.destacados.length <= 1);
});

test("cada video lleva forma de título y cubo de duración", () => {
  const r = analizar(datos(), { hoy: "2026-12-05" });
  for (const v of r.destacados) {
    assert.equal(typeof v.forma, "string");
    assert.ok(["<5", "5-10", "10-20", ">20"].includes(v.cubo_duracion));
  }
  const total = Object.values(r.por_duracion).reduce((a, g) => a + g.destacados + g.resto, 0);
  assert.equal(total, r.total_destacados + r.total_resto);
});

test("datos consultados hace 45 días avisan; recientes no", () => {
  assert.equal(analizar(datos(), { hoy: "2026-12-05" }).avisos.length, 0);
  const viejo = analizar(datos(), { hoy: "2027-01-14" });
  assert.ok(viejo.avisos.some((a) => /45 días/.test(a)));
});

test("datos sin «consultado» no inventan fecha: [FALTA] y aviso de la regla de 30 días", () => {
  const x = datos();
  delete x.consultado;
  const r = analizar(x, { hoy: "2026-12-05" });
  assert.equal(r.consultado, "[FALTA]");
  assert.ok(r.avisos.some((a) => /no traen la fecha de consulta/.test(a) && /30 días/.test(a)));
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "referentes-"));
  const f = path.join(d, "datos.json");
  fs.writeFileSync(f, JSON.stringify(x));
  const salida = correr(["analizar", "--datos", f]).stdout;
  assert.match(salida, /Fecha de consulta: \[FALTA\]/);
  assert.doesNotMatch(salida, /Datos consultados: \d/);
});

test("ningún canal con videos suficientes → salida 1", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "referentes-"));
  const f = path.join(d, "datos.json");
  const x = datos();
  x.canales = [x.canales[1]];
  fs.writeFileSync(f, JSON.stringify(x));
  assert.equal(correr(["analizar", "--datos", f]).codigo, 1);
});

test("canales: @, id UC… y enlaces se leen sin abrir nada", () => {
  assert.equal(normalizarCanal("https://www.youtube.com/@cocinafacil/videos"), "@cocinafacil");
  assert.equal(normalizarCanal("UCabcdefghijklmnopqrstuv"), "UCabcdefghijklmnopqrstuv");
  assert.equal(normalizarCanal("https://youtube.com/channel/UCabcdefghijklmnopqrstuv"), "UCabcdefghijklmnopqrstuv");
  assert.deepEqual(leerCanales("@a, @b,@a"), ["@a", "@b"]);
  assert.equal(planDeLlamadas(["@a"]).length, 3);
});

// Respuestas falsas con la forma de la YouTube Data API v3.
function apiFalsa(llamadas, { estado = 200 } = {}) {
  return async (url, init = {}) => {
    const u = String(url);
    const headers = init.headers instanceof Headers ? Object.fromEntries(init.headers) : init.headers || {};
    llamadas.push({ url: u, headers });
    const ok = estado >= 200 && estado < 300;
    let cuerpo;
    if (!ok) cuerpo = { error: { code: estado, message: "The request cannot be completed because you have exceeded your quota.", errors: [{ reason: "quotaExceeded" }] } };
    else if (u.includes("/channels")) cuerpo = { items: [{ id: "UCfalso0000000000000001", snippet: { title: "Canal Falso" }, statistics: { subscriberCount: "1200", hiddenSubscriberCount: false }, contentDetails: { relatedPlaylists: { uploads: "UUfalso0000000000000001" } } }] };
    else if (u.includes("/playlistItems")) cuerpo = { items: [{ contentDetails: { videoId: "v1" } }, { contentDetails: { videoId: "v2" } }] };
    else cuerpo = { items: ["v1", "v2"].map((id, i) => ({ id, snippet: { title: `Video ${i}`, publishedAt: "2026-11-01T10:00:00Z" }, statistics: { viewCount: String(1000 * (i + 1)), likeCount: "10", commentCount: "2" }, contentDetails: { duration: "PT10M5S" } })) };
    return { ok, status: estado, json: async () => cuerpo, text: async () => JSON.stringify(cuerpo) };
  };
}

test("traer arma las 3 llamadas esperadas con la llave en el encabezado y no en la URL", async () => {
  const llamadas = [];
  const antes = process.env.ARQ_SIN_RED;
  delete process.env.ARQ_SIN_RED;
  try {
    const r = await traer({ canales: ["@canalfalso"], pedir: apiFalsa(llamadas), llave: "llave-de-prueba-123", consultado: "2026-12-12" });
    assert.equal(r.ok, true, r.mensaje);
    assert.equal(llamadas.length, 3);
    assert.match(llamadas[0].url, /\/youtube\/v3\/channels\?/);
    assert.match(llamadas[0].url, /forHandle=/);
    assert.match(llamadas[1].url, /\/youtube\/v3\/playlistItems\?/);
    assert.match(llamadas[2].url, /\/youtube\/v3\/videos\?/);
    for (const l of llamadas) {
      assert.ok(!l.url.includes("llave-de-prueba-123"), "la llave no va en la URL");
      assert.ok(!/search/.test(l.url), "nunca usa la búsqueda");
      const enc = Object.entries(l.headers).find(([k]) => k.toLowerCase() === "x-goog-api-key");
      assert.ok(enc && enc[1] === "llave-de-prueba-123", "la llave va en el encabezado");
    }
    assert.equal(r.datos.fuente, "YouTube Data API v3");
    assert.equal(r.datos.consultado, "2026-12-12");
    assert.equal(r.datos.canales.length, 1);
    assert.ok(Array.isArray(r.datos.canales[0].videos));
  } finally {
    if (antes !== undefined) process.env.ARQ_SIN_RED = antes;
  }
});

test("respuesta 403 de cuota → mensaje en español y sin datos", async () => {
  const antes = process.env.ARQ_SIN_RED;
  delete process.env.ARQ_SIN_RED;
  try {
    const r = await traer({ canales: ["@canalfalso"], pedir: apiFalsa([], { estado: 403 }), llave: "x" });
    assert.equal(r.ok, false);
    assert.match(r.mensaje, /cuota/i);
  } finally {
    if (antes !== undefined) process.env.ARQ_SIN_RED = antes;
  }
});

test("--offline y el tope de unidades no llaman a pedir", async () => {
  let llamo = false;
  const pedir = async () => { llamo = true; throw new Error("no debía llamar"); };
  const off = await traer({ canales: ["@a", "@b"], offline: true, pedir, llave: "x" });
  assert.equal(off.ok, false);
  assert.equal(off.unidades, 6);
  assert.equal(off.plan.length, 6);
  const tope = await traer({ canales: Array.from({ length: 21 }, (_, i) => `@c${i}`), pedir, llave: "x" });
  assert.equal(tope.ok, false);
  assert.match(tope.mensaje, /63 unidades/);
  assert.equal(llamo, false);
  const c = correr(["traer", "--canales", "@a,@b"]);
  assert.equal(c.codigo, 1);
  assert.match(c.stdout, /no se llamó a la API/);
});

test("llave: sin .env sale 1; con uno de prueba sale 0 sin imprimir el valor", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "referentes-"));
  const sin = correr(["llave"], { cwd: d });
  assert.equal(sin.codigo, 1);
  assert.match(sin.stdout, /^no:/);
  fs.writeFileSync(path.join(d, ".env"), "YOUTUBE_API_KEY=valor-secreto-de-prueba\n");
  const con = correr(["llave"], { cwd: d });
  assert.equal(con.codigo, 0);
  assert.match(con.stdout, /^sí:/);
  assert.ok(!con.stdout.includes("valor-secreto-de-prueba") && !con.stderr.includes("valor-secreto-de-prueba"));
});
