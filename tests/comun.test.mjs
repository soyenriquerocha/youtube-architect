// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// comun.mjs (canon en scripts/comun/): transcripciones en cuatro formatos, oraciones, tiempos, CSV, similitud,
// capítulos con las reglas de YouTube, llaves y la llamada a la YouTube Data API con una red falsa (sin internet).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  leerTranscripcion, oraciones, aTiempo, deTiempo, leerCsv, similitud, coseno, raiz, normalizar, palabras, contenido,
  mediana, desviacion, regresion, validarCapitulos, leerLlave, pedirYouTube, traerCanal, duracionIso, leerArgs,
  cargarLexico, ErrorDeUso, ErrorDeDatos,
} from "../scripts/comun/comun.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FIX = (n) => path.join(RAIZ, "tests", "fixtures", n);
const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "comun-"));
const archivo = (nombre, texto) => { const r = path.join(carpeta, nombre); fs.writeFileSync(r, texto); return r; };

test("SRT, VTT y JSON de Whisper dan los mismos segmentos para la misma grabación", () => {
  const a = leerTranscripcion(FIX("cortes-demo.srt"));
  const b = leerTranscripcion(FIX("cortes-demo.vtt"));
  const c = leerTranscripcion(FIX("cortes-demo.whisper.json"));
  assert.equal(a.formato, "srt");
  assert.equal(b.formato, "vtt");
  assert.equal(c.formato, "whisper-json");
  assert.equal(a.segmentos.length, b.segmentos.length);
  assert.equal(a.segmentos.length, c.segmentos.length);
  a.segmentos.forEach((s, i) => {
    assert.ok(Math.abs(s.ini - b.segmentos[i].ini) < 0.01 && Math.abs(s.ini - c.segmentos[i].ini) < 0.01, `segmento ${i}`);
    assert.equal(normalizar(s.texto), normalizar(c.segmentos[i].texto));
  });
  assert.ok(c.segmentos.some((s) => Array.isArray(s.palabras) && s.palabras.length), "el JSON trae tiempos por palabra");
});

test("whisper.cpp (milisegundos), VTT sin horas con NOTE y etiquetas, y archivo sin tiempos", () => {
  const cpp = leerTranscripcion(archivo("cpp.json", JSON.stringify({ transcription: [{ offsets: { from: 0, to: 2500 }, text: " Hola." }, { offsets: { from: 3000, to: 4200 }, text: " Sigo." }] })));
  assert.equal(cpp.formato, "whispercpp-json");
  assert.equal(cpp.segmentos[1].ini, 3);
  assert.equal(cpp.duracion, 4.2);
  const vtt = leerTranscripcion(archivo("corto.vtt", "WEBVTT\n\nNOTE esto se ignora\n\nSTYLE\n::cue { color: red }\n\n1\n00:01.000 --> 00:02.500 align:start\n<c.amarillo>Primera</c> frase.\n\n00:03.000 --> 00:04.000\nSegunda.\n"));
  assert.equal(vtt.segmentos.length, 2);
  assert.equal(vtt.segmentos[0].texto, "Primera frase.");
  assert.equal(vtt.segmentos[0].fin, 2.5);
  assert.throws(() => leerTranscripcion(archivo("nada.srt", "esto no es una transcripción\n")), ErrorDeDatos);
  assert.throws(() => leerTranscripcion(archivo("roto.json", "{ no es json")), ErrorDeDatos);
});

test("oraciones corta en signo de cierre o en pausa de 0.6 s", () => {
  const o = oraciones([
    { ini: 0, fin: 1, texto: "Uno dos" },
    { ini: 1.1, fin: 2, texto: "tres." },
    { ini: 2.1, fin: 3, texto: "Cuatro" },
    { ini: 3.8, fin: 4.5, texto: "cinco" },
  ]);
  assert.deepEqual(o.map((x) => x.texto), ["Uno dos tres.", "Cuatro", "cinco"]);
  assert.equal(o[0].fin, 2);
});

test("tiempos: aTiempo y deTiempo", () => {
  assert.equal(aTiempo(75), "1:15");
  assert.equal(aTiempo(3675), "1:01:15");
  assert.equal(aTiempo(75, { horas: true }), "0:01:15");
  assert.equal(deTiempo("75"), 75);
  assert.equal(deTiempo("1:15"), 75);
  assert.equal(deTiempo("0:01:15"), 75);
  assert.equal(deTiempo("00:01:15,500"), 75.5);
  assert.throws(() => deTiempo("uno"), ErrorDeUso);
  assert.throws(() => deTiempo("1:75"), ErrorDeUso);
});

test("CSV con «;» y coma decimal, con comillas y BOM", () => {
  const f = leerCsv("﻿Posición;Retención (%)\n0;100\n2;88,5\n4;80 %\n");
  assert.deepEqual(f[1], { "Posición": 2, "Retención (%)": 88.5 });
  assert.equal(f[2]["Retención (%)"], 80);
  const g = leerCsv('Título,Fecha,Vistas\n"Hola, mundo","Aug 4, 2026",1180\n');
  assert.equal(g[0]["Título"], "Hola, mundo");
  assert.equal(g[0].Fecha, "Aug 4, 2026");
  assert.equal(g[0].Vistas, 1180);
  assert.deepEqual(leerCsv(""), []);
});

test("normalizar, palabras, contenido y raíz", () => {
  assert.equal(normalizar("¡Él SEMBRÓ 3 «tomates» en el año!"), "el sembro 3 tomates en el año");
  assert.deepEqual(palabras("¿Qué tal?"), ["que", "tal"]);
  assert.deepEqual(contenido(palabras("la luz de la maceta"), cargarLexico()), ["luz", "maceta"]);
  assert.equal(raiz("canciones"), "cancion");
  assert.equal(raiz("macetas"), "maceta");
  assert.equal(raiz("flores"), "flor");
});

test("similitud y coseno", () => {
  assert.equal(similitud("la cadena se limpia con aceite", "la cadena se limpia con un poco de aceite"), 1);
  assert.equal(similitud("tomates en maceta", "bicicleta de montaña"), 0);
  assert.equal(similitud("", "algo"), 0);
  assert.ok(Math.abs(coseno(new Map([["a", 1], ["b", 1]]), new Map([["a", 1], ["b", 1]])) - 1) < 1e-9);
  assert.equal(coseno(new Map([["a", 1]]), new Map([["b", 1]])), 0);
});

test("estadística básica", () => {
  assert.equal(mediana([3, 1, 2]), 2);
  assert.equal(mediana([4, 1, 2, 3]), 2.5);
  assert.equal(mediana([]), 0);
  assert.ok(Math.abs(desviacion([2, 4, 4, 4, 5, 5, 7, 9]) - 2.138) < 0.01);
  const { pendiente, corte } = regresion([0, 1, 2, 3], [1, 3, 5, 7]);
  assert.equal(pendiente, 2);
  assert.equal(corte, 1);
});

test("validarCapitulos: una lista buena y cinco malas, una por regla", () => {
  const c = (...xs) => xs.map((inicio) => ({ inicio }));
  assert.equal(validarCapitulos(c(0, 60, 180), { duracion: 300 }).ok, true);
  const malas = [
    c(5, 60, 180), // no empieza en 0:00
    c(0, 60), // menos de 3
    c(0, 120, 60), // no crece
    c(0, 5, 60), // uno de menos de 10 s
    c(0, 60, 310), // empieza después del final
  ];
  for (const m of malas) {
    const r = validarCapitulos(m, { duracion: 300 });
    assert.equal(r.ok, false, JSON.stringify(m));
    assert.ok(r.errores.length >= 1);
  }
});

test("leerArgs: tipos, camelCase, opción desconocida y valor faltante", () => {
  const { op, pos } = leerArgs(["a.srt", "--por-canal", "40", "--json", "--solo", "x,y"], { "--por-canal": "numero", "--json": "bandera", "--solo": "lista" });
  assert.deepEqual(pos, ["a.srt"]);
  assert.equal(op.porCanal, 40);
  assert.equal(op.json, true);
  assert.deepEqual(op.solo, ["x", "y"]);
  assert.throws(() => leerArgs(["--nada"], {}), ErrorDeUso);
  assert.throws(() => leerArgs(["--n"], { "--n": "numero" }), ErrorDeUso);
  assert.throws(() => leerArgs(["--n", "dos"], { "--n": "numero" }), ErrorDeUso);
});

test("leerLlave: del entorno o del .env, con comillas; null si no está", () => {
  const nombre = "PRUEBA_LLAVE_COMUN_XYZ";
  delete process.env[nombre];
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "llave-"));
  assert.equal(leerLlave(nombre, d), null);
  fs.writeFileSync(path.join(d, ".env"), `OTRA=1\nexport ${nombre}="abc123"\n`);
  assert.equal(leerLlave(nombre, d), "abc123");
  process.env[nombre] = "del-entorno";
  assert.equal(leerLlave(nombre, d), "del-entorno");
  delete process.env[nombre];
});

function redFalsa(llamadas, respuestas) {
  return async (url, init = {}) => {
    llamadas.push({ url: String(url), headers: init.headers || {} });
    const r = respuestas.shift();
    return { ok: r.estado < 300, status: r.estado, json: async () => r.cuerpo };
  };
}

test("pedirYouTube: llave en el encabezado y no en la URL; reintenta un 5xx; traduce la cuota", async () => {
  const antes = process.env.ARQ_SIN_RED;
  delete process.env.ARQ_SIN_RED;
  try {
    const llamadas = [];
    const r = await pedirYouTube("videos", { id: "abc" }, { pedir: redFalsa(llamadas, [{ estado: 503, cuerpo: {} }, { estado: 200, cuerpo: { items: [1] } }]), llave: "llave-secreta" });
    assert.deepEqual(r, { items: [1] });
    assert.equal(llamadas.length, 2, "un reintento tras el 503");
    assert.match(llamadas[0].url, /^https:\/\/www\.googleapis\.com\/youtube\/v3\/videos\?id=abc$/);
    assert.ok(!llamadas[0].url.includes("llave-secreta"));
    assert.equal(llamadas[0].headers["X-goog-api-key"], "llave-secreta");
    await assert.rejects(pedirYouTube("videos", {}, { pedir: redFalsa([], [{ estado: 403, cuerpo: { error: { errors: [{ reason: "quotaExceeded" }] } } }]), llave: "x" }), /cuota/);
    await assert.rejects(pedirYouTube("videos", {}, { pedir: redFalsa([], [{ estado: 400, cuerpo: { error: { message: "API key not valid." } } }]), llave: "x" }), /no es válida/);
    process.env.ARQ_SIN_RED = "1";
    await assert.rejects(pedirYouTube("videos", {}, { pedir: () => { throw new Error("no debía llamar"); }, llave: "x" }), /sin red/);
  } finally {
    if (antes === undefined) delete process.env.ARQ_SIN_RED;
    else process.env.ARQ_SIN_RED = antes;
  }
});

test("traerCanal: tres llamadas, duración ISO a segundos y suscriptores ocultos como null", async () => {
  const antes = process.env.ARQ_SIN_RED;
  delete process.env.ARQ_SIN_RED;
  try {
    const llamadas = [];
    const pedir = redFalsa(llamadas, [
      { estado: 200, cuerpo: { items: [{ id: "UCx", snippet: { title: "Canal X" }, statistics: { hiddenSubscriberCount: true }, contentDetails: { relatedPlaylists: { uploads: "UUx" } } }] } },
      { estado: 200, cuerpo: { items: [{ contentDetails: { videoId: "v1" } }] } },
      { estado: 200, cuerpo: { items: [{ id: "v1", snippet: { title: "Uno", publishedAt: "2026-11-01T00:00:00Z" }, statistics: { viewCount: "10" }, contentDetails: { duration: "PT1H2M5S" } }] } },
    ]);
    const { canal, unidades } = await traerCanal("@canalx", { porCanal: 80, pedir, llave: "k" });
    assert.equal(unidades, 3);
    assert.match(llamadas[0].url, /forHandle=%40canalx/);
    assert.match(llamadas[1].url, /maxResults=50/, "nunca pide más de 50 por página");
    assert.equal(canal.suscriptores, null);
    assert.equal(canal.videos[0].duracion_s, 3725);
    assert.equal(canal.videos[0].vistas, 10);
    assert.equal(duracionIso("PT45S"), 45);
    assert.equal(duracionIso("raro"), null);
  } finally {
    if (antes !== undefined) process.env.ARQ_SIN_RED = antes;
  }
});
