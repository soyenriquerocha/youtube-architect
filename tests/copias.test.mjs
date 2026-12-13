// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// Copias que deben ser idénticas byte a byte, según scripts/comun/copias.json: la biblioteca común, el léxico,
// gancho.mjs y titulo.mjs en cada skill que los usa, y la guardia del agente generado (plantilla-agente/.claude/hooks/),
// que es la misma del plugin (scripts/): así cada skill corre sola y la carpeta de la persona sigue protegida aunque
// use el agente sin el plugin.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { mapa } from "../scripts/sincronizar.mjs";

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const huella = (ruta) => crypto.createHash("sha256").update(fs.readFileSync(ruta)).digest("hex");
const rel = (p) => path.relative(RAIZ, p);

for (const { canon, copia, destino } of mapa(RAIZ)) {
  test(`${rel(copia)} es copia exacta de ${rel(canon)}`, () => {
    assert.ok(fs.existsSync(canon), `falta el canon ${rel(canon)}`);
    assert.ok(fs.existsSync(destino), `el mapa nombra una carpeta que no existe: ${rel(destino)}`);
    assert.ok(fs.existsSync(copia), `falta ${rel(copia)}: corre node scripts/sincronizar.mjs`);
    assert.equal(huella(copia), huella(canon), `${rel(copia)} difiere: corre node scripts/sincronizar.mjs`);
  });
}

test("cada script de skill que importa ./comun.mjs, ./gancho.mjs o ./titulo.mjs tiene su copia al lado", () => {
  const faltan = [];
  for (const skill of fs.readdirSync(path.join(RAIZ, "skills"))) {
    const dir = path.join(RAIZ, "skills", skill, "scripts");
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).filter((n) => n.endsWith(".mjs"))) {
      const texto = fs.readFileSync(path.join(dir, f), "utf8");
      for (const m of texto.matchAll(/from "\.\/([\w-]+\.mjs)"/g)) if (!fs.existsSync(path.join(dir, m[1]))) faltan.push(`${skill}/${f} → ${m[1]}`);
      if (/lexico-es\.json/.test(texto) && !fs.existsSync(path.join(dir, "lexico-es.json"))) faltan.push(`${skill}/${f} → lexico-es.json`);
    }
  }
  assert.deepEqual(faltan, []);
});

test("sincronizar.mjs --comprobar sale 0", () => {
  const r = spawnSync(process.execPath, [path.join(RAIZ, "scripts", "sincronizar.mjs"), "--comprobar"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test("las reglas de YouTube están cargadas y todas sus regex compilan", () => {
  const reglas = JSON.parse(fs.readFileSync(path.join(RAIZ, "scripts", "guardia-reglas.json"), "utf8"));
  assert.ok(reglas.pedir_si.length >= 15);
  assert.ok(reglas.negar_siempre.length >= 7);
  for (const r of [...reglas.pedir_si, ...reglas.negar_siempre]) assert.doesNotThrow(() => new RegExp(r.patron, "i"), r.id);
});
