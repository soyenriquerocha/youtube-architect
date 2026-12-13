// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// cortes.mjs (skill cortes): silencios con respiro, muletillas según contexto, tomas repetidas, arranques en falso,
// fusión de cortes, estilos, EDL y ritmo. Usa la misma grabación inventada en SRT, VTT y JSON de Whisper.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { analizar, fundir, codigo, edl, ESTILOS, buscarRepeticiones } from "../skills/cortes/scripts/cortes.mjs";
import { leerTranscripcion, cargarLexico } from "../skills/cortes/scripts/comun.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(RAIZ, "skills", "cortes", "scripts", "cortes.mjs");
const FIX = (n) => path.join(RAIZ, "tests", "fixtures", n);
const correr = (args) => {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8" });
  return { codigo: r.status, stdout: r.stdout, stderr: r.stderr };
};
const lexico = cargarLexico();
const de = (archivo, op = {}) => analizar(leerTranscripcion(FIX(archivo)), { lexico, ...op });
const todos = (r) => [...r.cortes, ...r.dudosos];
// Una muletilla «contiene» un texto si su texto normalizado lo trae.
const conTexto = (lista, t) => lista.filter((c) => (c.texto || "").toLowerCase().includes(t));

test("--help sale 0 en español; opción desconocida sale 2; --json es JSON válido", () => {
  const h = correr(["--help"]);
  assert.equal(h.codigo, 0);
  assert.match(h.stdout, /Uso:/);
  assert.equal(correr([FIX("cortes-demo.srt"), "--nada"]).codigo, 2);
  assert.equal(correr([FIX("cortes-demo.srt"), "--estilo", "rapidisimo"]).codigo, 2);
  const j = correr([FIX("cortes-demo.srt"), "--json"]);
  assert.equal(j.codigo, 0);
  assert.doesNotThrow(() => JSON.parse(j.stdout));
});

test("archivo ilegible sale 1", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "cortes-"));
  const f = path.join(d, "vacio.srt");
  fs.writeFileSync(f, "esto no es una transcripción\n");
  assert.equal(correr([f]).codigo, 1);
});

for (const archivo of ["cortes-demo.srt", "cortes-demo.vtt", "cortes-demo.whisper.json"]) {
  test(`${archivo}: el silencio sembrado de 1.8 s se corta dejando 0.18 s de respiro a cada lado`, () => {
    const t = leerTranscripcion(FIX(archivo));
    const k = t.segmentos.findIndex((s) => s.texto.trim().startsWith("Este…"));
    const antes = t.segmentos[k - 1];
    const r = de(archivo, { solo: ["silencio"] });
    const c = r.cortes.find((x) => x.ini > antes.fin - 0.5 && x.ini < t.segmentos[k].ini);
    assert.ok(c, "falta el corte del silencio");
    assert.ok(Math.abs(c.ini - (antes.fin + ESTILOS.agil.aire)) < 0.25, `inicio ${c.ini}`);
  });

  test(`${archivo}: «Este…» entero es muletilla segura y «este video» no cuenta`, () => {
    const r = de(archivo, { solo: ["muletilla"] });
    const este = conTexto(r.cortes, "este");
    assert.equal(este.length, 1, "solo el «Este…» suelto");
    assert.equal(este[0].certeza, "segura");
    assert.equal(conTexto(todos(r), "video").length, 0);
  });

  test(`${archivo}: «un tipo de» no cuenta; «tipo,» entre comas sale dudosa; «¿no?» al final cuenta`, () => {
    const r = de(archivo, { solo: ["muletilla"] });
    const tipos = conTexto(todos(r), "tipo");
    assert.equal(tipos.length, 1, "solo el «tipo,» entre comas");
    assert.equal(tipos[0].certeza, "dudosa");
    const t = leerTranscripcion(FIX(archivo));
    const seg = t.segmentos.find((s) => /un tipo de/.test(s.texto));
    assert.ok(!todos(r).some((c) => c.ini >= seg.ini && c.fin <= seg.fin + 0.3 && /tipo/i.test(c.texto)));
    const no = r.cortes.filter((c) => c.muletilla === "¿no?" || /^no$/i.test(c.texto));
    assert.equal(no.length, 1);
    assert.equal(no[0].certeza, "segura");
  });

  test(`${archivo}: la toma repetida corta la primera y conserva la segunda; el arranque en falso se corta`, () => {
    const t = leerTranscripcion(FIX(archivo));
    const tomas = t.segmentos.filter((s) => s.texto.startsWith("La cadena se limpia"));
    assert.equal(tomas.length, 2);
    const r = de(archivo, { solo: ["repeticion", "falso"] });
    const rep = r.cortes.filter((c) => c.tipo === "repeticion");
    assert.equal(rep.length, 1);
    assert.ok(Math.abs(rep[0].ini - tomas[0].ini) < 0.05);
    assert.ok(rep[0].fin <= tomas[1].ini + 0.01, "la segunda toma no se toca");
    const falso = r.cortes.filter((c) => c.tipo === "falso");
    assert.equal(falso.length, 1);
    assert.match(falso[0].texto, /^Lo que$/);
  });

  test(`${archivo}: la EDL conserva tramos que suman la duración final`, () => {
    const r = de(archivo);
    const suma = r.conservar.reduce((a, x) => a + (x.fin - x.ini), 0);
    assert.ok(Math.abs(suma - r.resumen.duracion_final) < 0.05);
    assert.ok(Math.abs(r.resumen.duracion_original - r.resumen.segundos_ahorrados - r.resumen.duracion_final) < 0.05);
    const lineas = edl(r).split("\n").filter((l) => /^\d{3}\s/.test(l));
    assert.equal(lineas.length, r.conservar.length);
    assert.equal(r.dudosos.every((d) => d.certeza === "dudosa"), true);
  });
}

test("sin tiempos por palabra lo dice; con ellos no", () => {
  assert.equal(de("cortes-demo.srt").resumen.sin_tiempos_por_palabra, true);
  assert.equal(de("cortes-demo.whisper.json").resumen.sin_tiempos_por_palabra, false);
});

test("el ritmo del JSON con tiempos por palabra coincide con el del SRT ±10 %", () => {
  const a = de("cortes-demo.srt").resumen.ppm;
  const b = de("cortes-demo.whisper.json").resumen.ppm;
  assert.ok(a > 100 && a < 260, `ppm ${a}`);
  assert.ok(Math.abs(a - b) / a <= 0.1, `${a} contra ${b}`);
});

test("dos cortes a 0.2 s se funden en uno con el tipo del más largo", () => {
  const f = fundir([
    { tipo: "muletilla", ini: 10, fin: 10.4, certeza: "segura" },
    { tipo: "silencio", ini: 10.6, fin: 12, certeza: "segura" },
    { tipo: "silencio", ini: 20, fin: 21, certeza: "segura" },
  ], 0.3);
  assert.equal(f.length, 2);
  assert.equal(f[0].ini, 10);
  assert.equal(f[0].fin, 12);
  assert.equal(f[0].tipo, "silencio");
  assert.deepEqual(f[0].partes, ["muletilla", "silencio"]);
});

test("--estilo natural da menos silencios que frenetico", () => {
  const n = de("cortes-demo.whisper.json", { estilo: "natural", solo: ["silencio"] }).cortes.length;
  const f = de("cortes-demo.whisper.json", { estilo: "frenetico", solo: ["silencio"] }).cortes.length;
  assert.ok(n < f, `${n} contra ${f}`);
});

test("códigos de tiempo a 30 y 25 cuadros", () => {
  assert.equal(codigo(62.5, 30), "00:01:02:15");
  assert.equal(codigo(3661, 25), "01:01:01:00");
});

test("con fps fraccionarios (29.97, 23.976, 59.94) los códigos son enteros y válidos (NON-DROP)", () => {
  for (const fps of [29.97, 23.976, 59.94]) {
    for (const seg of [0, 16.48, 62.5, 3661.2]) {
      const c = codigo(seg, fps);
      assert.match(c, /^\d{2}:\d{2}:\d{2}:\d{2}$/, `${seg} s a ${fps}: ${c}`);
      assert.ok(Number(c.slice(-2)) < Math.round(fps), c);
    }
  }
  assert.equal(codigo(1, 29.97), "00:00:01:00");
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "cortes-"));
  assert.equal(correr([FIX("cortes-demo.whisper.json"), "--salida", d, "--fps", "29.97"]).codigo, 0);
  const lineas = fs.readFileSync(path.join(d, "cortes.edl"), "utf8").split("\n").filter((l) => /^\d{3}\s/.test(l));
  for (const l of lineas) for (const tc of l.trim().split(/\s+/).slice(-4)) assert.match(tc, /^\d{2}:\d{2}:\d{2}:\d{2}$/, l);
  assert.match(fs.readFileSync(path.join(d, "cortes.edl"), "utf8"), /FCM: NON-DROP FRAME/);
});

test("--salida escribe los cuatro archivos", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "cortes-"));
  const c = correr([FIX("cortes-demo.whisper.json"), "--salida", d, "--fps", "25"]);
  assert.equal(c.codigo, 0);
  for (const f of ["cortes.json", "cortes.edl", "marcadores.csv", "tiempos.txt"]) assert.ok(fs.existsSync(path.join(d, f)), f);
  assert.match(fs.readFileSync(path.join(d, "marcadores.csv"), "utf8"), /^nombre,inicio,duracion,nota/);
  assert.match(fs.readFileSync(path.join(d, "cortes.edl"), "utf8"), /^TITLE: /);
  assert.match(fs.readFileSync(path.join(d, "tiempos.txt"), "utf8"), /de \d+:\d{2}\.\d a \d+:\d{2}\.\d · /);
});

test("toma repetida con pocas palabras de contenido: se detecta por todas sus palabras", () => {
  const frase = "Hoy te voy a enseñar un tipo de pan que es muy bueno.";
  const segs = [
    { ini: 0, fin: 3, texto: frase },
    { ini: 3.5, fin: 6.5, texto: frase },
    { ini: 7, fin: 10, texto: "Lo primero es la harina y el agua tibia." },
  ];
  const rep = buscarRepeticiones(segs, lexico);
  assert.equal(rep.length, 1);
  assert.equal(rep[0].ini, 0);
  assert.equal(rep[0].se_conserva, 3.5);
});

test("frases cortas distintas o con menos de 6 palabras no cuentan como toma repetida", () => {
  const segs = [
    { ini: 0, fin: 1, texto: "Sí, eso es." },
    { ini: 1.5, fin: 2.5, texto: "Sí, eso es." },
    { ini: 3, fin: 6, texto: "Hoy te voy a enseñar un tipo de pan." },
    { ini: 6.5, fin: 9, texto: "Mañana te voy a contar por qué se quema." },
  ];
  assert.equal(buscarRepeticiones(segs, lexico).length, 0);
});

test("frases que cambian una palabra de contenido salen «dudosa», no «segura»", () => {
  const pares = [
    ["Ahora vamos a agregar una taza de harina.", "Ahora vamos a agregar una taza de azúcar."],
    ["El primer error es no medir la pared antes de taladrar.", "El segundo error es no marcar la pared antes de taladrar."],
  ];
  for (const [a, b] of pares) {
    const segs = [
      { ini: 0, fin: 3, texto: a },
      { ini: 3.5, fin: 6.5, texto: b },
    ];
    const rep = buscarRepeticiones(segs, lexico);
    for (const c of rep) assert.equal(c.certeza, "dudosa", `${a} / ${b}`);
    const r = analizar({ segmentos: segs, duracion: 6.5 }, { lexico, solo: ["repeticion"] });
    assert.equal(r.cortes.filter((c) => c.tipo === "repeticion").length, 0, `${a} / ${b} no debe cortarse solo`);
  }
});
