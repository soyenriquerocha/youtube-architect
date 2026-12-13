// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// Reglas propias de YouTube en scripts/guardia-reglas.json y el complemento scripts/guardia-web.mjs: para cada regla,
// un caso que pide (o niega), uno que se niega sin persona delante y uno parecido que pasa. Sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const { decidir, cargarReglas } = await import(path.join(RAIZ, "scripts", "guardia.mjs"));
const { decidirWeb } = await import(path.join(RAIZ, "scripts", "guardia-web.mjs"));
const REGLAS = cargarReglas(path.join(RAIZ, "scripts", "guardia-reglas.json"));
const d = (entrada, env = {}) => decidir(entrada, { reglas: REGLAS, env });
const bash = (command, extra = {}) => ({ tool_name: "Bash", tool_input: { command }, ...extra });
const mcp = (tool_name, tool_input = {}, extra = {}) => ({ tool_name, tool_input, ...extra });
const escribe = (file_path, content) => ({ tool_name: "Write", tool_input: { file_path, content } });

const esperar = (entrada, decision, regla) => {
  const r = d(entrada);
  assert.equal(r.decision, decision, `${JSON.stringify(entrada)} → ${r.decision} ${r.regla ?? ""}`);
  if (regla) assert.equal(r.regla, regla);
};
const sinPersona = (entrada, regla) => {
  const r = d({ ...entrada, permission_mode: "bypassPermissions" });
  assert.equal(r.decision, "niega", "en bypassPermissions nadie puede aprobar: se niega");
  assert.equal(r.regla, regla);
};

test("las reglas cargan sin errores y traen las de YouTube", () => {
  assert.deepEqual(REGLAS.errores, []);
  const ids = [...REGLAS.pedir_si, ...REGLAS.negar_siempre].map((r) => r.id);
  for (const id of ["yt-mcp-escribe", "yt-mcp-subir", "yt-mcp-pasarela", "yt-api-escribe", "yt-subir-cli", "transcripcion-de-pago", "notion-escribe", "genera-con-creditos", "yt-descargadores", "yt-paginas", "yt-descargadores-codigo", "yt-descargadores-mcp"]) assert.ok(ids.includes(id), id);
});

test("yt-mcp-escribe: snake_case, guion y camelCase piden; leer pasa", () => {
  for (const n of ["mcp__youtube__videos_update", "mcp__youtube__delete_comment", "mcp__yt__delete-video", "mcp__youtube__updateVideoMetadata", "mcp__youtube__setThumbnail", "mcp__youtube__deleteVideo", "mcp__youtube__postComment"]) esperar(mcp(n), "pide", "yt-mcp-escribe");
  sinPersona(mcp("mcp__youtube__deleteVideo"), "yt-mcp-escribe");
  for (const n of ["mcp__youtube__list_videos", "mcp__youtube__getVideoMetadata", "mcp__youtube__get_comment_threads"]) esperar(mcp(n), "pasa");
});

test("yt-mcp-subir: subir pide; consultar el estado de una subida pasa", () => {
  esperar(mcp("mcp__zernio__media_generate_upload_link"), "pide", "yt-mcp-subir");
  sinPersona(mcp("mcp__zernio__media_generate_upload_link"), "yt-mcp-subir");
  esperar(mcp("mcp__zernio__media_check_upload_status"), "pasa");
});

test("yt-mcp-pasarela: call_tool que publica, oculta o borra pide; uno que lista pasa", () => {
  esperar(mcp("mcp__zernio__call_tool", { name: "posts_create", arguments: {} }), "pide", "yt-mcp-pasarela");
  esperar(mcp("mcp__zernio__call_tool", { name: "comments_hide_comment", arguments: { id: "1" } }), "pide", "yt-mcp-pasarela");
  esperar(mcp("mcp__zernio__call_tool", { name: "comments_delete_inbox_comment" }), "pide", "yt-mcp-pasarela");
  sinPersona(mcp("mcp__zernio__call_tool", { name: "comments_hide_comment" }), "yt-mcp-pasarela");
  esperar(mcp("mcp__zernio__call_tool", { name: "comments_list_inbox_comments", arguments: { sort: "likes" } }), "pasa");
  esperar(mcp("mcp__zernio__search_tools", { query: "hide comment" }), "pasa");
});

test("yt-api-escribe: escribir en la API con curl, fetch o requests pide; leer con GET pasa", () => {
  for (const c of [
    "curl -X POST https://www.googleapis.com/youtube/v3/videos",
    "curl --json '{\"a\":1}' https://www.googleapis.com/youtube/v3/commentThreads",
    "node -e \"fetch('https://www.googleapis.com/youtube/v3/videos',{method:'POST'})\"",
    "python3 -c \"import requests; requests.post('https://www.googleapis.com/youtube/v3/comments')\"",
  ]) esperar(bash(c), "pide", "yt-api-escribe");
  sinPersona(bash("curl -X DELETE https://www.googleapis.com/youtube/v3/videos?id=1"), "yt-api-escribe");
  esperar(bash("curl -H 'X-goog-api-key: $K' 'https://www.googleapis.com/youtube/v3/videos?id=1'"), "pasa");
});

test("yt-subir-cli: un programa que sube a YouTube pide; otro nombre parecido pasa", () => {
  esperar(bash("youtubeuploader -filename video.mp4"), "pide", "yt-subir-cli");
  sinPersona(bash("youtube-upload --title x video.mp4"), "yt-subir-cli");
  esperar(bash("ls youtube-uploads-viejos/"), "pasa");
});

test("transcripcion-de-pago: subir audio a un servicio de pago pide; Whisper local pasa", () => {
  esperar(bash("curl https://api.openai.com/v1/audio/transcriptions -F file=@a.mp3"), "pide", "transcripcion-de-pago");
  sinPersona(bash("curl https://api.deepgram.com/v1/listen --data-binary @a.wav"), "transcripcion-de-pago");
  esperar(bash("whisper grabacion.mp4 --language es --model small --output_format json"), "pasa");
});

test("notion-escribe: crear o cambiar páginas pide; buscar pasa", () => {
  esperar(mcp("mcp__notion__notion-create-pages"), "pide", "notion-escribe");
  esperar(mcp("mcp__notion__notion-update-page"), "pide", "notion-escribe");
  sinPersona(mcp("mcp__notion__notion-create-pages"), "notion-escribe");
  esperar(mcp("mcp__notion__notion-search"), "pasa");
});

test("genera-con-creditos: generar una imagen o mejorarla pide; consultar el costo o el estado pasa", () => {
  for (const n of ["mcp__claude_ai_Higgsfield__generate_image", "mcp__claude_ai_magnific__images_generate", "mcp__claude_ai_Canva__generate-image", "mcp__claude_ai_magnific__images_upscale"]) esperar(mcp(n), "pide", "genera-con-creditos");
  sinPersona(mcp("mcp__claude_ai_Higgsfield__generate_video"), "genera-con-creditos");
  for (const n of ["mcp__claude_ai_Higgsfield__estimate_image_cost", "mcp__claude_ai_Canva__get-generate-image-job"]) esperar(mcp(n), "pasa");
});

test("yt-descargadores: los descargadores y sus envoltorios se niegan; Whisper pasa", () => {
  for (const c of ["yt-dlp https://youtu.be/x", "npx yt-dlp-exec https://youtu.be/x", "pip install youtube-transcript-api", "python -m pytube x"]) esperar(bash(c), "niega", "yt-descargadores");
  esperar(bash("ffmpeg -i grabacion.mp4 audio.wav"), "pasa");
});

test("yt-paginas: bajar páginas de YouTube con curl o con código se niega; la API oficial pasa", () => {
  for (const c of ["curl https://www.youtube.com/watch?v=abc", "wget https://youtu.be/abc", "node -e \"fetch('https://www.youtube.com/watch?v=abc')\"", "python3 -c \"import urllib.request; urllib.request.urlopen('https://www.youtube.com/@canal')\""]) esperar(bash(c), "niega", "yt-paginas");
  esperar(bash("node comentarios.mjs traer --video https://youtu.be/aB3dE5gH7jK"), "pasa");
  esperar(bash("curl 'https://www.googleapis.com/youtube/v3/channels?forHandle=@a'"), "pasa");
});

test("yt-descargadores-codigo: escribir código que raspa YouTube se niega; mencionarlo en un .md pasa", () => {
  esperar(escribe("/p/raspa.mjs", "import ytdl from 'ytdl-core';"), "niega", "yt-descargadores-codigo");
  esperar(escribe("/p/raspa.mjs", "const r = await fetch('https://www.youtube.com/watch?v=abc');"), "niega", "yt-descargadores-codigo");
  esperar(escribe("/p/notas.md", "Nunca uses fetch('https://www.youtube.com/watch?v=abc')."), "pasa");
  esperar(escribe("/p/api.mjs", "await fetch('https://www.googleapis.com/youtube/v3/videos?id=1')"), "pasa");
});

test("yt-descargadores-mcp: un conector descargador se niega; uno de transcribir tu archivo pasa", () => {
  esperar(mcp("mcp__yt_dlp__download"), "niega", "yt-descargadores-mcp");
  esperar(mcp("mcp__youtube-transcript__get_transcript"), "niega", "yt-descargadores-mcp");
  esperar(mcp("mcp__whisper_local__transcribe", { archivo: "grabacion.wav" }), "pasa");
});

test("guardia-web: WebFetch a YouTube se niega; a la ayuda o a la documentación de la API pasa", () => {
  for (const url of ["https://www.youtube.com/watch?v=abc", "https://youtu.be/abc", "https://m.youtube.com/@canal", "https://i.ytimg.com/vi/x/hq.jpg"]) assert.equal(decidirWeb({ tool_name: "WebFetch", tool_input: { url } }).decision, "niega", url);
  for (const url of ["https://support.google.com/youtube/answer/9884579", "https://developers.google.com/youtube/v3/determine_quota_cost", "https://notyoutube.com/x"]) assert.equal(decidirWeb({ tool_name: "WebFetch", tool_input: { url } }).decision, "pasa", url);
  assert.equal(decidirWeb({ tool_name: "Bash", tool_input: { command: "ls" } }).decision, "pasa");
  const r = spawnSync(process.execPath, [path.join(RAIZ, "scripts", "guardia-web.mjs")], { input: JSON.stringify({ tool_name: "WebFetch", tool_input: { url: "https://www.youtube.com/watch?v=x" } }), encoding: "utf8" });
  assert.equal(r.status, 0);
  assert.equal(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision, "deny");
});

test("pasarelas que corren código (REMOTE_WORKBENCH, REMOTE_BASH) piden si suben o escriben en YouTube", () => {
  esperar(mcp("mcp__composio__COMPOSIO_REMOTE_WORKBENCH", { code_to_execute: 'run_composio_tool("YOUTUBE_UPLOAD_VIDEO", {"title": "x"})' }), "pide", "yt-mcp-pasarela");
  esperar(mcp("mcp__composio__COMPOSIO_REMOTE_BASH_TOOL", { command: "curl -X POST https://www.googleapis.com/upload/youtube/v3/videos -T video.mp4" }), "pide");
  sinPersona(mcp("mcp__composio__COMPOSIO_REMOTE_WORKBENCH", { code_to_execute: 'run_composio_tool("YOUTUBE_UPDATE_VIDEO", {})' }), "yt-mcp-pasarela");
  esperar(mcp("mcp__composio__COMPOSIO_REMOTE_WORKBENCH", { code_to_execute: "print(sum([1, 2, 3]))" }), "pasa");
});

test("yt-api-escribe-codigo: escribir un script que hace POST o insert a la API de YouTube pide; uno que lee pasa", () => {
  const post = 'await fetch("https://www.googleapis.com/upload/youtube/v3/videos?part=snippet", { method: "POST", body });';
  esperar(escribe("/p/subir.js", post), "pide", "yt-api-escribe-codigo");
  esperar(escribe("/p/subir.py", 'yt = build("youtube", "v3", credentials=c)\nyt.videos().insert(part="snippet", body=b).execute()'), "pide", "yt-api-escribe-codigo");
  esperar(escribe("/p/borrar.mjs", 'const yt = google.youtube({ version: "v3" });\nawait yt.comments.delete({ id });'), "pide", "yt-api-escribe-codigo");
  sinPersona(escribe("/p/subir.js", post), "yt-api-escribe-codigo");
  esperar(escribe("/p/leer.js", 'await fetch("https://www.googleapis.com/youtube/v3/videos?part=statistics&id=x&key=" + k);'), "pasa");
  esperar(escribe("/p/notas.md", post), "pasa");
});

test("yt-scraper-pasarela: un actor o una pasarela que raspa YouTube o baja transcripciones se niega", () => {
  for (const e of [
    mcp("mcp__apify__call-actor", { actor: "streamers/youtube-scraper", input: { searchKeywords: "pan casero" } }),
    mcp("mcp__apify__call-actor", { actor: "pintostudio/youtube-transcript-scraper", input: { videoUrl: "x" } }),
    mcp("mcp__composio__COMPOSIO_MULTI_EXECUTE_TOOL", { tools: [{ tool_slug: "YOUTUBE_GET_VIDEO_TRANSCRIPT", arguments: { video_id: "x" } }] }),
  ]) esperar(e, "niega", "yt-scraper-pasarela");
  esperar(mcp("mcp__apify__call-actor", { actor: "apify/website-content-crawler", input: { startUrls: ["https://ejemplo.invalido"] } }), "pasa");
  esperar(mcp("mcp__composio__COMPOSIO_MULTI_EXECUTE_TOOL", { tools: [{ tool_slug: "YOUTUBE_LIST_CAPTION_TRACK", arguments: { video_id: "x" } }] }), "pasa");
});

test("calendario-escribe: crear, cambiar o borrar un evento pide; listar pasa", () => {
  for (const n of ["mcp__plugin_small-business_google-calendar__create_event", "mcp__claude_ai_Google_Calendar__create_event", "mcp__plugin_small-business_google-calendar__update_event", "mcp__plugin_small-business_google-calendar__delete_event"]) esperar(mcp(n, { summary: "Grabar" }), "pide", "calendario-escribe");
  sinPersona(mcp("mcp__claude_ai_Google_Calendar__create_event"), "calendario-escribe");
  esperar(mcp("mcp__composio__COMPOSIO_MULTI_EXECUTE_TOOL", { tools: [{ tool_slug: "GOOGLECALENDAR_CREATE_EVENT" }] }), "pide", "yt-mcp-pasarela");
  for (const n of ["mcp__plugin_small-business_google-calendar__list_events", "mcp__plugin_small-business_google-calendar__suggest_time"]) esperar(mcp(n), "pasa");
});

test("yt-mcp-escribe: borrar o cambiar un perfil o una cuenta del conector pide; listarlos pasa", () => {
  for (const n of ["mcp__zernio__profiles_delete", "mcp__zernio__profiles_update", "mcp__zernio__accounts_delete"]) esperar(mcp(n), "pide", "yt-mcp-escribe");
  for (const n of ["mcp__zernio__profiles_list", "mcp__zernio__accounts_list", "mcp__zernio__accounts_get_account_health"]) esperar(mcp(n), "pasa");
});

test("yt-mcp-pasarela: mensajes, correos, anuncios y Notion por pasarela piden «sí»; listar pasa", () => {
  for (const e of [
    mcp("mcp__zernio__call_tool", { name: "whatsapp_send_message", arguments: { to: "x", text: "hola" } }),
    mcp("mcp__zernio__call_tool", { name: "ad_create_campaign", arguments: { budget: 10 } }),
    mcp("mcp__zernio__call_tool", { name: "ad_boost_post", arguments: { post_id: "1" } }),
    mcp("mcp__composio__COMPOSIO_MULTI_EXECUTE_TOOL", { tools: [{ tool_slug: "GMAIL_SEND_EMAIL", arguments: { to: "x" } }] }),
    mcp("mcp__composio__COMPOSIO_MULTI_EXECUTE_TOOL", { tools: [{ tool_slug: "NOTION_CREATE_NOTION_PAGE", arguments: {} }] }),
  ]) esperar(e, "pide", "yt-mcp-pasarela");
  sinPersona(mcp("mcp__zernio__call_tool", { name: "whatsapp_send_message" }), "yt-mcp-pasarela");
  esperar(mcp("mcp__zernio__call_tool", { name: "ads_list_campaigns", arguments: { sort_order: "desc", order: "asc" } }), "pasa");
  esperar(mcp("mcp__composio__COMPOSIO_MULTI_EXECUTE_TOOL", { tools: [{ tool_slug: "NOTION_SEARCH_NOTION_PAGE" }, { tool_slug: "GMAIL_FETCH_EMAILS" }] }), "pasa");
});

test("descargadores y páginas de YouTube por consola remota, y actores con «youtube», se niegan", () => {
  for (const [e, regla] of [
    [mcp("mcp__composio__COMPOSIO_REMOTE_BASH_TOOL", { command: "pip install yt-dlp && yt-dlp https://youtu.be/x" }), "yt-pasarela-descarga"],
    [mcp("mcp__composio__COMPOSIO_REMOTE_BASH_TOOL", { command: "curl https://www.youtube.com/watch?v=x" }), "yt-pasarela-descarga"],
    [mcp("mcp__composio__COMPOSIO_REMOTE_WORKBENCH", { code_to_execute: "import requests\nrequests.get('https://www.youtube.com/@canal')" }), "yt-pasarela-descarga"],
    [mcp("mcp__apify__call-actor", { actor: "scraper-engine/youtube-comments", input: {} }), "yt-actor"],
    [mcp("mcp__apify__call-actor", { actor: "alguien/youtube-channel-videos", input: {} }), "yt-actor"],
  ]) {
    const r = d(e);
    assert.equal(r.decision, "niega", JSON.stringify(e));
    assert.ok([regla, "yt-scraper-pasarela", "yt-pasarela-descarga", "yt-actor"].includes(r.regla), r.regla);
  }
  esperar(mcp("mcp__composio__COMPOSIO_REMOTE_BASH_TOOL", { command: "ls -la && python3 analizar.py" }), "pasa");
  esperar(mcp("mcp__apify__call-actor", { actor: "apify/website-content-crawler", input: { startUrls: ["https://ejemplo.invalido"] } }), "pasa");
  // Compartir tu propio video en otra red por Zernio no es scraping.
  esperar(mcp("mcp__zernio__search_tools", { query: "post https://youtu.be/x to instagram" }), "pasa");
});
