// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// escaleta.mjs (skill guion): estructura del guion, cifras sin etiqueta, pedidos en la salida y duración estimada.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { leerGuion, revisar, tieneCifra, contarPedidos } from "../skills/guion/scripts/escaleta.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(RAIZ, "skills", "guion", "scripts", "escaleta.mjs");
const OK = path.join(RAIZ, "tests", "fixtures", "guion-ok.md");
const MALO = path.join(RAIZ, "tests", "fixtures", "guion-malo.md");
const correr = (args) => {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8" });
  return { codigo: r.status, stdout: r.stdout, stderr: r.stderr };
};
const PEDIDOS = ["suscríbete", "dale like", "comenta", "comparte"];

test("--help sale 0 en español; opción desconocida sale 2; --json es JSON válido", () => {
  const h = correr(["--help"]);
  assert.equal(h.codigo, 0);
  assert.match(h.stdout, /Uso:/);
  assert.match(h.stdout, /Salida:/);
  const d = correr([OK, "--nada"]);
  assert.equal(d.codigo, 2);
  assert.match(d.stderr, /opción desconocida/);
  const j = correr([OK, "--json"]);
  assert.equal(j.codigo, 0);
  assert.doesNotThrow(() => JSON.parse(j.stdout));
});

test("el guion bueno sale 0 con tiempos por sección", () => {
  const j = correr([OK, "--json"]);
  const r = JSON.parse(j.stdout);
  assert.equal(r.ok, true);
  assert.deepEqual(r.errores, []);
  const clases = r.secciones.map((s) => s.clase);
  for (const c of ["gancho", "mapa", "bloque", "remate", "salida"]) assert.ok(clases.includes(c), c);
  for (const s of r.secciones) assert.ok(s.segundos > 0, s.titulo);
  const suma = Math.round(r.secciones.reduce((a, s) => a + s.segundos, 0) * 10) / 10;
  assert.ok(Math.abs(suma - r.total_s) < 0.2);
  assert.equal(r.avisos.filter((a) => a.id === "duracion").length, 0, "el bueno cae dentro de ±15 % del objetivo");
});

test("el guion malo reporta cada error por separado y sale 1", () => {
  const c = correr([MALO, "--json"]);
  assert.equal(c.codigo, 1);
  const r = JSON.parse(c.stdout);
  const ids = r.errores.map((e) => e.id);
  assert.ok(ids.includes("sin-puente"), "bloque sin puente");
  assert.equal(r.errores.filter((e) => e.id === "cifra-sin-etiqueta").length, 2, "73% y 1500 pesos");
  assert.ok(ids.includes("varios-pedidos"), "más de un pedido en la salida");
  assert.ok(r.avisos.some((a) => a.id === "sin-mapa"));
  assert.ok(r.avisos.some((a) => a.id === "poca-imagen"));
});

test("un año no cuenta como cifra de datos; un porcentaje, dinero o 3 dígitos sí", () => {
  assert.equal(tieneCifra("en 2026 todo cambia"), false);
  assert.equal(tieneCifra("el 40% lo sabe"), true);
  assert.equal(tieneCifra("cuesta $90"), true);
  assert.equal(tieneCifra("perdí 1,500 pesos"), true);
  assert.equal(tieneCifra("tardé 250 horas"), true);
  assert.equal(tieneCifra("tres veces y 2 días"), false);
  assert.equal(tieneCifra("dato [FALTA: 35%]"), false, "lo que va dentro de la etiqueta no se dice");
});

test("una cifra con etiqueta pasa; sin etiqueta falla", () => {
  const base = (fila) => `# Guion · x\n## Gancho\n| Dices | Se ve |\n|---|---|\n| ${fila} | plano |\n## Bloque 1 · a\n| Dices | Se ve |\n|---|---|\n| hola | b |\nPuente: y luego\n## Bloque 2 · b\n| Dices | Se ve |\n|---|---|\n| adiós | c |\n## Remate\n| Dices | Se ve |\n|---|---|\n| fin | d |\n## Salida\n| Dices | Se ve |\n|---|---|\n| mira el siguiente | e |\n`;
  const sin = revisar(leerGuion(base("El 30% falla")), { pedidos: PEDIDOS });
  assert.ok(sin.errores.some((e) => e.id === "cifra-sin-etiqueta"));
  const con = revisar(leerGuion(base("El 30% falla [fuente: encuesta de mi comunidad]")), { pedidos: PEDIDOS });
  assert.equal(con.errores.length, 0);
  const propio = revisar(leerGuion(base("Ahorré 400 pesos [dato propio]")), { pedidos: PEDIDOS });
  assert.equal(propio.errores.length, 0);
});

test("faltan secciones y bloques: errores claros", () => {
  const r = revisar(leerGuion("# Guion · y\n## Bloque 1 · solo\n| Dices | Se ve |\n|---|---|\n| algo | algo |\n"), { pedidos: PEDIDOS });
  const ids = r.errores.map((e) => `${e.id}:${e.seccion || ""}`);
  assert.ok(ids.includes("falta-seccion:gancho"));
  assert.ok(ids.includes("falta-seccion:remate"));
  assert.ok(ids.includes("falta-seccion:salida"));
  assert.ok(ids.includes("pocos-bloques:"));
});

test("--ppm cambia la duración estimada y un gancho largo avisa", () => {
  const lento = JSON.parse(correr([OK, "--ppm", "100", "--json"]).stdout);
  const rapido = JSON.parse(correr([OK, "--ppm", "200", "--json"]).stdout);
  assert.ok(lento.total_s > rapido.total_s);
  const r = JSON.parse(correr([OK, "--gancho-max", "5", "--json"]).stdout);
  assert.ok(r.avisos.some((a) => a.id === "gancho-largo"));
});

test("contarPedidos encuentra pedidos sin importar acentos ni mayúsculas", () => {
  assert.deepEqual(contarPedidos("Suscribete y DALE LIKE", PEDIDOS), ["suscríbete", "dale like"]);
  assert.deepEqual(contarPedidos("mira el video que sigue", PEDIDOS), []);
});

test("archivo que no existe sale 1 y sin ruta sale 2", () => {
  assert.equal(correr([path.join(RAIZ, "no-existe.md")]).codigo, 1);
  assert.equal(correr([]).codigo, 2);
  assert.ok(fs.existsSync(OK));
});
