// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// gancho.mjs (canon en scripts/comun/, copias en guion, shorts y auditoria): seis señales, saturación, candado,
// cierre que mata la intriga, ritmo, pesos personales y salida del script. Ganchos inventados, sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { evaluarGancho, separarBloques, PESOS } from "../scripts/comun/gancho.mjs";
import { cargarLexico } from "../scripts/comun/comun.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(RAIZ, "scripts", "comun", "gancho.mjs");
const correr = (args) => {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8" });
  return { codigo: r.status, stdout: r.stdout, stderr: r.stderr };
};
const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "gancho-"));
const archivo = (nombre, texto) => { const r = path.join(carpeta, nombre); fs.writeFileSync(r, texto); return r; };
const BUENO = "¿Sabes por qué el 80% de tus jitomates se rajan antes de madurar? Te enseño a evitarlo en 3 pasos.";

test("--help sale 0 en español; opción desconocida sale 2; --json es JSON válido", () => {
  const h = correr(["--help"]);
  assert.equal(h.codigo, 0);
  assert.match(h.stdout, /Uso:/);
  assert.match(h.stdout, /gancho/);
  assert.equal(correr(["--texto", BUENO, "--nada"]).codigo, 2);
  assert.equal(correr([]).codigo, 2, "sin --texto ni --archivo es error de uso");
  const j = correr(["--texto", BUENO, "--json"]);
  assert.equal(j.codigo, 0, j.stderr);
  assert.equal(JSON.parse(j.stdout).resultados.length, 1);
});

test("un gancho con cifra, segunda persona e intriga queda en «listo»", () => {
  const r = evaluarGancho(BUENO);
  assert.equal(r.veredicto, "listo", JSON.stringify(r.senales));
  assert.ok(r.total >= 68);
  assert.equal(r.senales.arranque, 10);
});

test("el mismo gancho empezando con un saludo pierde el arranque y no puede quedar «listo» (candado)", () => {
  const r = evaluarGancho(`Hola, bienvenidos a mi canal. ${BUENO}`);
  assert.equal(r.senales.arranque, 0);
  assert.notEqual(r.veredicto, "listo");
  const colgado = evaluarGancho(`Entonces ${BUENO.replace("¿Sabes", "¿sabes")}`);
  assert.equal(colgado.senales.arranque, 0, "abrir con «entonces» cuenta como arranque perdido");
});

test("repetir «tú» 8 veces no sube «para_ti» más allá de 10", () => {
  const r = evaluarGancho("Tú, tú, tú, tú, tú, tú, tú, tú: el 80% de tus jitomates se rajan.");
  assert.ok(r.senales.para_ti <= 10);
  assert.ok(r.puntos.para_ti <= PESOS.para_ti);
});

test("un «porque» después de la intriga la baja", () => {
  const sin = evaluarGancho("¿Por qué se rajan tus jitomates en 3 días con este riego que usas?");
  const con = evaluarGancho("¿Por qué se rajan tus jitomates? Porque los riegas de noche y eso los revienta en 3 días.");
  assert.ok(con.senales.intriga < sin.senales.intriga, `${con.senales.intriga} contra ${sin.senales.intriga}`);
});

test("un gancho de 60 palabras cae en ritmo 2 y no puede quedar «listo»", () => {
  const largo = `${BUENO} ${"Y luego te cuento todo lo demás con calma mientras regamos la huerta juntos".repeat(4)}`;
  const r = evaluarGancho(largo);
  assert.ok(r.palabras >= 60);
  assert.equal(r.senales.ritmo, 2);
  assert.notEqual(r.veredicto, "listo");
});

test("--ppm cambia los segundos", () => {
  const a = evaluarGancho(BUENO, { ppm: 165 });
  const b = evaluarGancho(BUENO, { ppm: 120 });
  assert.ok(b.segundos > a.segundos);
});

test("pesos_gancho que no suma 100 se ignora con aviso; uno que sí suma, manda", () => {
  const lex = cargarLexico();
  const malo = evaluarGancho(BUENO, { lexico: { ...lex, pesos_gancho: { concreto: 50, intriga: 50, tension: 50, para_ti: 0, arranque: 0, ritmo: 0 } } });
  assert.ok(malo.avisos.some((a) => /pesos_gancho/.test(a)));
  assert.equal(malo.total, evaluarGancho(BUENO).total);
  const bueno = evaluarGancho(BUENO, { lexico: { ...lex, pesos_gancho: { concreto: 0, intriga: 0, tension: 100, para_ti: 0, arranque: 0, ritmo: 0 } } });
  assert.equal(bueno.total, 0, "sin tensión y con todo el peso en tensión, suma 0");
});

test("devuelve tipo, señal más floja con consejo y eco con el título", () => {
  const r = evaluarGancho(BUENO, { titulo: "Por qué se rajan los jitomates" });
  assert.equal(typeof r.tipo, "string");
  assert.ok(r.tipo !== "");
  assert.ok(Object.keys(PESOS).includes(r.mas_floja));
  assert.ok(r.consejo.length > 10);
  assert.ok(r.eco_titulo >= 1);
  const sinEco = evaluarGancho(BUENO, { titulo: "Mi bicicleta nueva de montaña" });
  assert.equal(sinEco.eco_titulo, 0);
  assert.ok(sinEco.avisos.some((a) => /no retoma el título/.test(a)));
});

test("un archivo con 3 bloques devuelve 3 resultados", () => {
  const f = archivo("tres.txt", `${BUENO}\n\nCuidado: este error con la composta te cuesta 2 meses de cosecha.\n\n¿Qué pasa si siembras cilantro en invierno?\n`);
  assert.equal(separarBloques(fs.readFileSync(f, "utf8")).length, 3);
  const j = correr(["--archivo", f, "--json"]);
  assert.equal(j.codigo, 0, j.stderr);
  assert.equal(JSON.parse(j.stdout).resultados.length, 3);
});

test("todos en «rehacer» → salida 1", () => {
  const f = archivo("malos.txt", "Hola a todos.\n\nBueno pues eso.\n");
  assert.equal(correr(["--archivo", f]).codigo, 1);
});
