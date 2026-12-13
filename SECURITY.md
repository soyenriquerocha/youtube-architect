# Seguridad

## Cómo reportar un problema
Si encuentras una falla de seguridad (por ejemplo, una forma de que el agente publique, mande mensajes o gaste sin tu
«sí», o de que lea tu `.env`), **no abras un issue público**. Usa el reporte privado de GitHub:
pestaña **Security → Report a vulnerability** en
[github.com/soyenriquerocha/youtube-architect](https://github.com/soyenriquerocha/youtube-architect/security/advisories/new).

Incluye qué escribiste, qué pasó y qué esperabas. Nunca mandes llaves reales: si una se filtró, cámbiala primero en su
servicio. Te respondo en cuanto pueda y te aviso cuando salga el arreglo.

## Qué protege la guardia
La guardia (`scripts/guardia.mjs`, más `scripts/guardia-web.mjs` para `WebFetch`) es un hook (un programa que corre
antes de cada acción de Claude) que viene con el plugin. Hace esto:

- **Pide aprobación** antes de cualquier acción con efecto afuera: publicar, mandar mensajes, gastar dinero o
  créditos, desplegar, y lo propio de YouTube: subir, editar, programar, despublicar o borrar un video, un short, una miniatura,
  una lista o un comentario en tu canal (por un conector, por la pasarela `call_tool` de un conector, o por la API con
  `curl`, `fetch` o `requests`), subir tu video a otro servicio, transcribir en un servicio de pago, generar imágenes,
  videos o audio con créditos (por ejemplo, una miniatura) y escribir en tu Notion. Vale también cuando la acción
  entra por una pasarela que corre otra herramienta (`call_tool` de Zernio, `MULTI_EXECUTE` de Composio): mandar un
  WhatsApp o un correo, crear o impulsar un anuncio o escribir en Notion por ahí también pide tu «sí». Claude Code te
  muestra la pregunta y tú decides.
- **Se niega siempre** a bajar videos, subtítulos o páginas de YouTube con descargadores (yt-dlp y sus envoltorios),
  con `curl` o `wget`, con `WebFetch`, con código en un comando (`fetch`, `urlopen`, `requests.get` sobre youtube.com),
  con un script que lo haga (al escribirlo), con conectores descargadores, con una consola remota (`REMOTE_BASH` o
  `REMOTE_WORKBENCH` de Composio) o con un actor de Apify que tenga «youtube» en el nombre, y a automatizar un navegador
  sobre YouTube y otras redes.
  Va contra sus Términos de Servicio; los datos entran por la API oficial con tu llave o por lo que exportas.
- **Se niega** a esas acciones cuando Claude corre sin supervisión: en modo `bypassPermissions` o `dontAsk`, o con
  `claude -p`. Ahí no hay nadie para decir «sí», así que la respuesta es no.
- **Protege tus llaves**: frena lecturas de `.env` y búsquedas amplias que lo incluirían.

Las reglas exactas de este plugin están en `scripts/guardia-reglas.json`.

## Qué no protege
- Lo que apruebas tú: si dices «sí», la acción pasa.
- Las skills copiadas con `exportar`: sin el plugin queda la copia de la guardia que `empezar` dejó en `.claude/hooks/`
  (y los permisos de `.claude/settings.json`, que niegan `WebFetch` a YouTube); si nunca corriste `empezar`, no hay
  guardia por código.
- Formas de escribir código que la guardia no reconoce: es una red de seguridad por patrones, no un muro. Las reglas
  de `CLAUDE.md` siguen pidiendo tu «sí» para todo lo que tiene efecto.
- Tu cuenta, tu computadora o los servicios que conectes: cuida tus llaves y usa permisos mínimos en cada servicio.

## Versiones con soporte
Solo la última versión publicada recibe arreglos de seguridad. Actualiza con
`claude plugin update youtube-architect@youtube-architect`.
