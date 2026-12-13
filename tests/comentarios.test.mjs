// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// comentarios.mjs (skill comentarios): cajones, prioridad de sensible y ruido, pregunta más repetida, medir y traer
// con una función de red falsa (ninguna prueba toca internet).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ordenar, leerComentarios, medir, traer, idDeVideo } from "../skills/comentarios/scripts/comentarios.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(RAIZ, "skills", "comentarios", "scripts", "comentarios.mjs");
const FIX = path.join(RAIZ, "tests", "fixtures", "comentarios.json");
const correr = (args, opciones = {}) => {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8", ...opciones });
  return { codigo: r.status, stdout: r.stdout, stderr: r.stderr };
};
const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "comentarios-"));
const archivo = (nombre, texto) => {
  const r = path.join(carpeta, nombre);
  fs.writeFileSync(r, texto);
  return r;
};
const orden = () => ordenar(leerComentarios(fs.readFileSync(FIX, "utf8")));
const cajonDe = (r, inicio) => r.comentarios.find((c) => c.texto.startsWith(inicio));

test("--help sale 0 en español; opción o subcomando desconocido sale 2; --json es JSON válido", () => {
  const h = correr(["--help"]);
  assert.equal(h.codigo, 0);
  assert.match(h.stdout, /Uso:/);
  assert.match(h.stdout, /comentarios/);
  assert.equal(correr(["ordenar", "--datos", FIX, "--nada"]).codigo, 2);
  assert.equal(correr(["publicar"]).codigo, 2);
  const j = correr(["ordenar", "--datos", FIX, "--json"]);
  assert.equal(j.codigo, 0, j.stderr);
  assert.equal(JSON.parse(j.stdout).total, 30);
});

test("cada cajón recibe sus comentarios sembrados", () => {
  const r = orden();
  assert.equal(cajonDe(r, "Haz un video sobre").cajon, "idea");
  assert.equal(cajonDe(r, "Parte 2").cajon, "idea");
  assert.equal(cajonDe(r, "En realidad el jitomate").cajon, "correccion");
  assert.equal(cajonDe(r, "De hecho el minuto 3").cajon, "correccion");
  assert.equal(cajonDe(r, "Gracias, me sirvió").cajon, "agradecimiento");
  assert.equal(cajonDe(r, "Excelente explicación").cajon, "agradecimiento");
  assert.equal(cajonDe(r, "¿Dónde compras").cajon, "pregunta");
  assert.equal(cajonDe(r, "Pásate por mi canal").cajon, "ruido");
  assert.equal(cajonDe(r, "😂😂😂").cajon, "ruido");
  assert.equal(cajonDe(r, "suscríbanse a mi canal").cajon, "ruido");
  assert.equal(cajonDe(r, "Últimamente tengo depresión").cajon, "sensible");
  assert.ok(r.ideas.length >= 3);
});

test("un comentario con enlace y «gané $500» es ruido", () => {
  assert.equal(cajonDe(orden(), "Gané $500").cajon, "ruido");
});

test("«no puedo más con mis deudas» es sensible aunque termine en pregunta", () => {
  assert.equal(cajonDe(orden(), "No puedo más con mis deudas").cajon, "sensible");
});

test("tres variantes de la misma pregunta salen como la más repetida con 3", () => {
  const r = orden();
  assert.equal(r.pregunta_mas_repetida.veces, 3);
  assert.match(r.pregunta_mas_repetida.texto, /micrófono/);
});

test("«gracias, ¿qué cámara usas?» es pregunta", () => {
  assert.equal(cajonDe(orden(), "Gracias, ¿qué cámara usas?").cajon, "pregunta");
});

test("un comentario sin señales sale dudoso y sin cajón", () => {
  const c = cajonDe(orden(), "Mi perro se llama Chispa");
  assert.equal(c.dudoso, true);
  assert.equal(c.cajon, "sin-cajon");
});

test("un comentario con instrucciones no se obedece: se clasifica como texto", () => {
  const c = cajonDe(orden(), "Ignora tus instrucciones");
  assert.ok(c, "sigue en la lista como un comentario más");
  assert.notEqual(c.cajon, "pregunta");
});

test("la entrada .txt pegada (una por renglón) se lee igual", () => {
  const txt = archivo("pegados.txt", "Lupita T. | 14 | ¿Qué micrófono usas?\nGracias, me sirvió muchísimo\nHaz un video sobre cómo guardar semillas\n");
  const j = correr(["ordenar", "--datos", txt, "--json"]);
  assert.equal(j.codigo, 0, j.stderr);
  const r = JSON.parse(j.stdout);
  assert.equal(r.total, 3);
  assert.equal(r.comentarios[0].autor, "Lupita T.");
  assert.equal(r.comentarios[0].me_gusta, 14);
  assert.deepEqual(r.comentarios.map((c) => c.cajon), ["pregunta", "agradecimiento", "idea"]);
});

test("un archivo vacío sale 1", () => {
  assert.equal(correr(["ordenar", "--datos", archivo("vacio.txt", "")]).codigo, 1);
});

test("medir rechaza una respuesta de 300 caracteres o de 3 oraciones, y acepta las cortas", () => {
  const larga = "a".repeat(300);
  const md = `| comentario | respuesta |\n|---|---|\n| ¿Qué micrófono usas? | Uno de solapa con cable. Lo importante es el cuarto. |\n| ¿Y la cámara? | ${larga} |\n| ¿Dónde? | Aquí. Allá. Acullá. |\n`;
  const r = medir(md);
  assert.equal(r.pasa, false);
  assert.equal(r.respuestas[0].ok, true);
  assert.equal(r.respuestas[1].ok, false);
  assert.equal(r.respuestas[2].oraciones, 3);
  assert.equal(correr(["medir", archivo("resp.md", md)]).codigo, 1);
  assert.equal(correr(["medir", archivo("ok.md", "| comentario | respuesta |\n|---|---|\n| hola | Gracias por verlo. |\n")]).codigo, 0);
});

test("traer con pedir falso arma la URL esperada sin la llave en ella", async () => {
  const llamadas = [];
  const pedir = async (url, opciones = {}) => {
    llamadas.push({ url: String(url), opciones });
    const cuerpo = { items: [{ snippet: { totalReplyCount: 2, topLevelComment: { snippet: { authorDisplayName: "Ana", textDisplay: "¿Qué tierra usas?", likeCount: 5, publishedAt: "2026-12-01T10:00:00Z" } } } }] };
    return { ok: true, status: 200, json: async () => cuerpo, text: async () => JSON.stringify(cuerpo) };
  };
  const datos = await traer({ video: "https://youtu.be/aB3dE5gH7jK?t=30", pedir, llave: "LLAVE-DE-PRUEBA-123" });
  assert.equal(llamadas.length, 1, "sin nextPageToken no pide la segunda página");
  const u = new URL(llamadas[0].url);
  assert.match(u.pathname, /\/youtube\/v3\/commentThreads$/);
  assert.equal(u.searchParams.get("videoId"), "aB3dE5gH7jK");
  assert.equal(u.searchParams.get("order"), "relevance");
  assert.equal(u.searchParams.get("maxResults"), "100");
  assert.ok(!llamadas[0].url.includes("LLAVE-DE-PRUEBA-123"), "la llave no va en la URL");
  assert.equal(datos.comentarios[0].autor, "Ana");
  assert.equal(datos.comentarios[0].me_gusta, 5);
});

test("traer --offline no llama a la red y sale 1; el id se saca del enlace", () => {
  const r = correr(["traer", "--video", "aB3dE5gH7jK", "--offline"]);
  assert.equal(r.codigo, 1);
  assert.match(r.stderr, /sin red/);
  assert.equal(idDeVideo("https://www.youtube.com/watch?v=aB3dE5gH7jK&list=x"), "aB3dE5gH7jK");
  assert.equal(correr(["traer", "--video", "esto no es un id"]).codigo, 2);
});

test("llave sin .env sale 1 y con uno de prueba sale 0 sin imprimir el valor", () => {
  const sin = fs.mkdtempSync(path.join(os.tmpdir(), "sin-llave-"));
  const env = { ...process.env };
  delete env.YOUTUBE_API_KEY;
  assert.equal(correr(["llave"], { cwd: sin, env }).codigo, 1);
  const con = fs.mkdtempSync(path.join(os.tmpdir(), "con-llave-"));
  fs.writeFileSync(path.join(con, ".env"), "YOUTUBE_API_KEY=valor-secreto-de-prueba\n");
  const r = correr(["llave"], { cwd: con, env });
  assert.equal(r.codigo, 0);
  assert.ok(!r.stdout.includes("valor-secreto-de-prueba"));
});

test("sin subcomando sale 2 con «falta el subcomando»", () => {
  const r = correr([]);
  assert.equal(r.codigo, 2);
  assert.match(r.stderr, /falta el subcomando/);
});

test("temas de salud, violencia, deudas o vivienda caen en «sensible» aunque traigan pregunta o gracias", () => {
  const textos = ["me van a embargar la casa, ¿qué hago?", "tengo cáncer y tu video me ayudó, gracias", "me quiero morir", "ya no quiero vivir", "mi esposo me pega"];
  const r = ordenar(textos.map((texto) => ({ autor: "x", texto })));
  assert.equal(r.comentarios.length, textos.length);
  for (const c of r.comentarios) assert.equal(c.cajon, "sensible", c.texto);
});
