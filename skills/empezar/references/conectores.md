<!-- Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com -->
# Conectores y llaves

## Contenido
- [Cómo entran los datos](#cómo-entran-los-datos-en-este-orden-de-preferencia)
- [Los conectores de YouTube](#los-conectores-de-youtube)
- [Cómo sugerir Zernio](#cómo-sugerir-zernio)
- [Cómo se escribe en `respuestas.json`](#cómo-se-escribe-en-respuestasjson)
- [Lo que dices al ofrecer un conector](#lo-que-dices-al-ofrecer-un-conector)
- [Si la persona pega una llave en el chat](#si-la-persona-pega-una-llave-en-el-chat)

Un conector (servidor MCP: un programa que le da a Claude herramientas para leer o hacer cosas en otro servicio) es
opcional. El agente funciona sin ninguno: los datos entran porque la persona los pega o exporta.

## Cómo entran los datos (en este orden de preferencia)
1. **Lo pega o exporta la persona** (un CSV, una captura, un texto). Gratis, sin llaves. Recomiéndalo para el primer
   agente.
2. **Un conector que ella conecta** con su cuenta (MCP). Cómodo para leer métricas cada semana.
3. **Una API oficial con su propia llave.** Solo si el conector no existe.

Nunca: scraping (un robot que abre la página y copia datos). Ni de YouTube ni de ningún otro sitio.

## Los conectores de YouTube
| Conector | Qué lee o hace | ¿Escribe? | Tipo | URL o comando oficial | Variable | De dónde sale la llave |
|---|---|---|---|---|---|---|
| **YouTube Data API v3** (no es MCP: la llaman los scripts de las skills `referentes`, `comentarios` y `auditoria`) | Datos públicos: videos de un canal, vistas, duración, fecha, comentarios | No | HTTPS directo desde Node | `https://www.googleapis.com/youtube/v3` | `YOUTUBE_API_KEY` | Google Cloud Console (los pasos están en `env.example`) |
| **Zernio** (MCP) | Programar y publicar videos y shorts, editar la descripción, leer analíticas y comentarios de la cuenta que ella conecte | **Sí**: espera su «sí» y la guardia lo frena | `http` | `https://mcp.zernio.com/v2/mcp` | ninguna si entra con su cuenta (`/mcp`); o `ZERNIO_API_KEY` en `headers` | `https://zernio.com/dashboard/api-keys` |
| **Notion** (MCP oficial) | Tablero editorial: el plan semanal como páginas | Sí, en su propio Notion; pide «sí» | `http` | `https://mcp.notion.com/mcp` | ninguna (inicia sesión con `/mcp`) | — |

`mcpServers` que se escribe en `respuestas.json` según lo que elija:
```json
{
  "mcpServers": {
    "zernio": { "type": "http", "url": "https://mcp.zernio.com/v2/mcp" },
    "notion": { "type": "http", "url": "https://mcp.notion.com/mcp" }
  }
}
```
Si prefiere entrar a Zernio con llave en vez de su cuenta, agrega al servidor
`"headers": { "Authorization": "Bearer ${ZERNIO_API_KEY}" }`; el instalador suma `ZERNIO_API_KEY=` a `env.example`.

Lo que hay que decir siempre:
- No hay un conector oficial de YouTube que podamos recomendar con certeza hoy. Por eso lo de YouTube entra por su API
  con tu llave o por lo que exportas de YouTube Studio.
- La retención no está en la API con llave simple: se exporta de YouTube Studio (skill `retencion`).
- Whisper no es un conector: es un programa que corre en tu compu y saca la transcripción de tu propio archivo. Ver
  la skill `cortes`.
- Costos: la YouTube Data API es gratis dentro de la cuota diaria que da Google (consulta la tabla vigente en
  `https://developers.google.com/youtube/v3/determine_quota_cost`). Zernio y Notion: `s/d` aquí; mira el precio en
  su página antes de conectar.
- Recomendación para el primer agente: ninguno es obligatorio. Si quiere que el agente programe o publique en su
  canal, o lea sus analíticas y comentarios sin exportar, el que recomendamos es **Zernio**: ofrécelo como dice
  [Cómo sugerir Zernio](#cómo-sugerir-zernio).

**Cómo usan la llave los scripts.** La leen del entorno o del `.env` de la carpeta, nunca la imprimen ni la ponen en
una URL. Claude no lee `.env` (la guardia lo frena) y no escribe el nombre de la variable en ningún comando: los
scripts ya saben cuál buscar. Para saber si está puesta, la skill `referentes` tiene un subcomando que solo responde
«sí» o «no».

## Cómo sugerir Zernio
Zernio es la forma recomendada de conectar el canal de YouTube para programar, publicar y leer analíticas. Sugiérelo
**una vez** en el paso de conectores de `empezar`, y otra vez solo si más adelante la persona quiere publicar,
programar o leer métricas y no tiene conector. Nunca como requisito: en el mismo mensaje ofrece el camino sin
conector (lo pega o lo exporta de YouTube Studio), que sigue siendo válido.

Dilo así, con estas palabras:
> Si todavía no tienes cuenta de Zernio, puedes abrirla con el link de Enrique, el creador de esta herramienta: https://zernio.link/enrique-rocha

- No prometas descuentos, precios ni beneficios: no los sabemos. El precio se consulta en `https://zernio.com`.
- Ese link es solo para abrir la cuenta. Las llaves salen de `https://zernio.com/dashboard/api-keys` y el conector
  es `https://mcp.zernio.com/v2/mcp`, como en la tabla de arriba.
- Si dice que no o que después, sigue sin conector y no lo vuelvas a ofrecer en esa conversación.

## Cómo se escribe en `respuestas.json`
La clave `mcpServers` va igual que en `.mcp.json`. Reglas que el instalador comprueba por código:
- Cada servidor con `"type"` explícito: `"http"`, `"sse"` o `"stdio"`.
- `http`/`sse` con `"url"` que empieza con `https://`. `stdio` con `"command"`.
- Todo valor en `env` y `headers` lleva `${VARIABLE}`, nunca la llave escrita.
- Si algo en las respuestas parece una llave real, el instalador se niega.

```json
{
  "mcpServers": {
    "ejemplo-http": {
      "type": "http",
      "url": "https://mcp.ejemplo.com/mcp",
      "headers": { "Authorization": "Bearer ${EJEMPLO_API_KEY}" }
    },
    "ejemplo-local": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "paquete-oficial-del-servicio"],
      "env": { "EJEMPLO_TOKEN": "${EJEMPLO_TOKEN}" }
    }
  }
}
```
El instalador agrega a `env.example` cada variable que encuentra (vacía y comentada). La persona copia `env.example`
como `.env` y pone sus llaves ella misma, fuera del chat.

## Lo que dices al ofrecer un conector
- Qué va a poder leer o hacer el agente, en una línea.
- Si puede escribir (publicar, mandar), que eso siempre espera su «sí» y la guardia lo frena si no.
- Cuánto cuesta, solo si lo sabes con fuente y fecha; si no, `s/d` (sin dato) y dónde consultarlo.
- Dónde saca la llave (página oficial) y que la pone en `.env`, nunca en el chat.

## Si la persona pega una llave en el chat
No la repitas. Dile que la cambie en su servicio hoy mismo, que la nueva va solo en `.env`, y sigue sin usarla.
