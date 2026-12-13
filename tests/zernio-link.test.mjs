// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// El link de Zernio de Enrique: está en la guía de conectores y en el agente generado (después de instalar), no en
// los README, y no hay ningún otro link de zernio.link en el repo.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LINK = "https://zernio.link/enrique-rocha";
const FRASE = `Si todavía no tienes cuenta de Zernio, puedes abrirla con el link de Enrique, el creador de esta herramienta: ${LINK}`;
const leer = (...p) => fs.readFileSync(path.join(...p), "utf8");

test("conectores.md trae la sección «Cómo sugerir Zernio» con la frase exacta", () => {
  const texto = leer(RAIZ, "skills", "empezar", "references", "conectores.md");
  assert.match(texto, /^## Cómo sugerir Zernio$/m);
  assert.ok(texto.includes(FRASE), "falta la frase exacta con el link");
  const copia = path.join(RAIZ, "skills", "evolucionar", "references", "conectores.md");
  if (fs.existsSync(copia)) assert.equal(leer(copia), texto, "la copia de evolucionar debe ser idéntica");
});

test("el agente generado por el instalador sugiere el link cuando no hay conector", () => {
  const plantilla = path.join(RAIZ, "plantilla-agente");
  const campos = new Set();
  const recorrer = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const r = path.join(dir, e.name);
      for (const m of e.name.matchAll(/«([A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ0-9_]*)»/g)) campos.add(m[1]);
      if (e.isDirectory()) recorrer(r);
      else for (const m of leer(r).matchAll(/«([A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ0-9_]*)»/g)) campos.add(m[1]);
    }
  };
  recorrer(plantilla);
  const datos = Object.fromEntries([...campos].map((c) => [c, `valor-de-${c.toLowerCase()}`]));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "zernio-"));
  const destino = path.join(tmp, "proyecto");
  fs.mkdirSync(destino);
  const archivoDatos = path.join(tmp, "respuestas.json");
  fs.writeFileSync(archivoDatos, JSON.stringify(datos));
  const r = spawnSync(process.execPath, [path.join(RAIZ, "skills", "empezar", "scripts", "instalar.mjs"),
    "--plantilla", plantilla, "--destino", destino, "--datos", archivoDatos, "--si", "--json"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const claude = leer(destino, "CLAUDE.md");
  assert.ok(claude.includes(LINK), "el CLAUDE.md generado no trae el link");
  assert.match(claude, /no hay conector/);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test("los README no traen el link", () => {
  for (const f of ["README.md", "README.en.md"]) assert.ok(!leer(RAIZ, f).includes("zernio.link"), `${f} no debe traer zernio.link`);
});

test("no hay otro link de zernio.link en el repo", () => {
  const malos = [];
  const recorrer = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if ([".git", "node_modules"].includes(e.name)) continue;
      const r = path.join(dir, e.name);
      if (e.isDirectory()) { recorrer(r); continue; }
      if (!/\.(md|mjs|js|json|txt|example)$/.test(e.name) && e.name !== "env.example") continue;
      for (const m of leer(r).matchAll(/zernio\.link\/[^\s)»"'`<>]*/g)) {
        if (m[0] !== "zernio.link/enrique-rocha") malos.push(`${path.relative(RAIZ, r)}: ${m[0]}`);
      }
    }
  };
  recorrer(RAIZ);
  assert.deepEqual(malos, []);
});
