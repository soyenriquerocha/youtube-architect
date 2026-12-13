#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// sincronizar.mjs: copia el canon (scripts/comun/ y la guardia) a cada skill y a la plantilla del agente, byte a byte,
// según scripts/comun/copias.json. Así cada skill corre sola, también después de `exportar`. Con --comprobar no
// escribe nada y sale 1 si alguna copia falta o difiere (lo usa la CI). Solo librería estándar de Node >= 20.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, "..");

const AYUDA = `sincronizar.mjs: copia el canon de scripts/ a las skills y a plantilla-agente/.

Uso:
  node scripts/sincronizar.mjs [--comprobar] [--json]

  --comprobar  no escribe; sale 1 si alguna copia falta o difiere del canon.
  --json       imprime el resultado en JSON.

El mapa vive en scripts/comun/copias.json. Edita siempre el canon, nunca las copias.
Salida: 0 bien · 1 hay copias distintas o faltantes (con --comprobar) o el mapa nombra algo que no existe · 2 error de uso.`;

const huella = (ruta) => crypto.createHash("sha256").update(fs.readFileSync(ruta)).digest("hex");

/** Lee el mapa y devuelve la lista plana [{ canon, copia }] con rutas absolutas. */
export function mapa(raiz = RAIZ) {
  const j = JSON.parse(fs.readFileSync(path.join(raiz, "scripts", "comun", "copias.json"), "utf8"));
  return j.copias.flatMap((c) => c.destinos.map((d) => ({
    canon: path.join(raiz, "scripts", c.canon),
    copia: path.join(raiz, d, path.basename(c.canon)),
    destino: path.join(raiz, d),
  })));
}

export function sincronizar({ comprobar = false, raiz = RAIZ } = {}) {
  const r = { copiadas: [], iguales: [], distintas: [], faltan: [], errores: [] };
  const rel = (p) => path.relative(raiz, p);
  for (const { canon, copia, destino } of mapa(raiz)) {
    if (!fs.existsSync(canon)) { r.errores.push(`no existe el canon ${rel(canon)}`); continue; }
    if (!fs.existsSync(destino)) { r.errores.push(`el mapa nombra una carpeta que no existe: ${rel(destino)}`); continue; }
    const existe = fs.existsSync(copia);
    if (existe && huella(copia) === huella(canon)) { r.iguales.push(rel(copia)); continue; }
    if (comprobar) { (existe ? r.distintas : r.faltan).push(rel(copia)); continue; }
    fs.copyFileSync(canon, copia);
    r.copiadas.push(rel(copia));
  }
  r.ok = r.errores.length === 0 && r.distintas.length === 0 && r.faltan.length === 0;
  return r;
}

function principal(argv) {
  const op = { comprobar: false, json: false };
  for (const a of argv) {
    if (a === "--help" || a === "-h") { process.stdout.write(AYUDA + "\n"); return 0; }
    if (a === "--comprobar") op.comprobar = true;
    else if (a === "--json") op.json = true;
    else { process.stderr.write(`Error de uso: opción desconocida: ${a}\nPrueba con --help.\n`); return 2; }
  }
  const r = sincronizar({ comprobar: op.comprobar });
  if (op.json) process.stdout.write(JSON.stringify(r, null, 2) + "\n");
  else {
    const l = [];
    if (r.copiadas.length) l.push(`Copiadas (${r.copiadas.length}):`, ...r.copiadas.map((x) => `  ${x}`));
    if (r.distintas.length) l.push(`Distintas del canon (${r.distintas.length}):`, ...r.distintas.map((x) => `  ${x}`));
    if (r.faltan.length) l.push(`Faltan (${r.faltan.length}):`, ...r.faltan.map((x) => `  ${x}`));
    for (const e of r.errores) l.push(`Error: ${e}`);
    l.push(r.ok ? `Listo: ${r.iguales.length + r.copiadas.length} copias iguales al canon.` : op.comprobar ? "No pasa: corre «node scripts/sincronizar.mjs» y vuelve a comprobar." : "No pasa: revisa los errores.");
    process.stdout.write(l.join("\n") + "\n");
  }
  return r.ok ? 0 : 1;
}

if (process.argv[1] && fs.realpathSync(path.resolve(process.argv[1])) === fs.realpathSync(fileURLToPath(import.meta.url))) process.exitCode = principal(process.argv.slice(2));
