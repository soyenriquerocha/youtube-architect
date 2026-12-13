#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// guardia-web.mjs: complemento de YouTube Architect a la guardia de la serie. La guardia compartida (guardia.mjs) mira
// comandos, conectores MCP y archivos; esta mira WebFetch: abrir una página de YouTube con WebFetch es scraping y se
// niega siempre, también cuando usas solo el plugin (sin la carpeta del agente que deja `empezar`).
// Las páginas de ayuda (support.google.com/youtube) y la documentación de la API (developers.google.com) sí se pueden
// abrir. Hook PreToolUse: recibe { tool_name, tool_input } por stdin; si niega, imprime el JSON «deny» y sale 0.
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

// Dominios de YouTube que son páginas o servicios internos, no la API oficial. Se comparan por sufijo del host.
export const DOMINIOS = ["youtube.com", "youtu.be", "youtube-nocookie.com", "youtubei.googleapis.com", "googlevideo.com", "ytimg.com", "suggestqueries.google.com"];

const MOTIVO = "guardia de YouTube Architect [yt-webfetch]: abrir páginas de YouTube con WebFetch es scraping y va contra sus Términos de Servicio. Los datos entran por la YouTube Data API con tu llave (skills referentes, comentarios y auditoria), por lo que exportas de YouTube Studio o por lo que pegas en el chat.";

/** ¿La URL es de un dominio de YouTube que no se abre? */
export function esDeYouTube(url) {
  let host;
  try { host = new URL(String(url)).hostname.toLowerCase(); } catch { host = String(url ?? "").toLowerCase().replace(/^[a-z]+:\/\//, "").split(/[/?#:]/)[0]; }
  return DOMINIOS.some((d) => host === d || host.endsWith(`.${d}`));
}

/** { decision: "niega" | "pasa", motivo }. */
export function decidirWeb(entrada) {
  if (entrada?.tool_name !== "WebFetch") return { decision: "pasa", motivo: null };
  return esDeYouTube(entrada?.tool_input?.url) ? { decision: "niega", motivo: MOTIVO } : { decision: "pasa", motivo: null };
}

function principal() {
  if (process.argv.includes("--help")) {
    process.stdout.write("guardia-web.mjs: hook PreToolUse que niega WebFetch a páginas de YouTube.\n\nUso: node guardia-web.mjs < entrada.json\n\nSalida: 0 siempre; si niega, imprime el JSON «deny».\n");
    return;
  }
  let crudo = "";
  try { crudo = fs.readFileSync(0, "utf8"); } catch { return; }
  let entrada;
  try { entrada = JSON.parse(crudo); } catch { return; }
  const r = decidirWeb(entrada);
  if (r.decision === "niega") process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: r.motivo } }) + "\n");
}

if (process.argv[1] && fs.realpathSync(path.resolve(process.argv[1])) === fs.realpathSync(fileURLToPath(import.meta.url))) principal();
