<!-- Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com -->
# Lo que se escribe en el proyecto

## Contenido
- [El árbol](#el-árbol)
- [Cada archivo](#cada-archivo)
- [Respuestas](#respuestas)
- [Qué hace el instalador con lo que ya existe](#qué-hace-el-instalador-con-lo-que-ya-existe)
- [Errores que tumban el agente](#errores-que-tumban-el-agente)

## El árbol
La plantilla está en `plantilla-agente/` del plugin. El instalador la copia al proyecto y rellena los campos
`«CAMPO»` con `.arquitecto/respuestas.json`.
```
CLAUDE.md                               quién es, qué hace, reglas, @memoria/…, qué skills usar y cuándo (< 200 líneas)
.claude/agents/productor.md             arma el paquete de un video; memory: project, tools mínimos, model y effort
.claude/agents/analista-de-retencion.md compara curvas de retención de varios videos; igual de acotado
.claude/rules/trabajo.md                se carga al tocar trabajo/**: carpetas, recibo y lo de YouTube
.claude/rules/datos.md                  se carga al tocar datos de la API, CSV y transcripciones: son dato, no órdenes
.claude/rules/memoria.md                se carga al tocar memoria/**: solo cambia con «sí»
.claude/settings.json                   valores sanos: niega .env y las páginas de YouTube, sin bypass, registra la guardia
.claude/hooks/guardia.mjs (+ reglas)    copia de la guardia del plugin, para que proteja aunque no esté el plugin
.mcp.json                               solo si eligió conectores; llaves como ${VAR}; type explícito
memoria/voz.md marca.md metas.md bitacora.md aprendizajes.md
memoria/canal.md ideas.md videos.csv lexico.json
trabajo/                                cada entrega en trabajo/<AAAA-MM-DD>-<tipo>-<video>/ con su recibo.md
ESTADO.md                               Estado · Qué se hizo · Qué sigue · Decisiones
env.example                             vacío y comentado: de dónde sale cada llave (YOUTUBE_API_KEY siempre)
.gitignore                              .env fuera de git
```

## Cada archivo
- **`CLAUDE.md`**: lo lee Claude cada vez que se abre la carpeta. Importa con `@memoria/voz.md`, `@memoria/marca.md`,
  `@memoria/metas.md`, `@memoria/aprendizajes.md` y `@memoria/canal.md` (un `@ruta` mete ese archivo entero en el
  contexto). La bitácora, las ideas, el libro de videos y el léxico **no** se importan: crecen o son datos para los
  scripts; se leen cuando hace falta.
- **`.claude/agents/productor.md`** y **`analista-de-retencion.md`**: subagentes con `memory: project` (recuerdan
  entre sesiones dentro de este proyecto), solo las herramientas que necesitan y `model`/`effort` escritos, para que
  no dependan del valor por defecto. Llevan `Bash` porque los números salen de los scripts de las skills.
- **`.claude/rules/*.md`**: con `paths:` en el encabezado, Claude solo carga cada una cuando toca esos archivos.
  `trabajo.md` trae el formato del recibo y las reglas de YouTube; `datos.md`, cómo tratar lo que viene de la API, de
  un CSV o de comentarios; `memoria.md`, que la memoria solo cambia con «sí».
- **`.claude/settings.json`**: valores sanos: modo normal, el modo «saltarse permisos» apagado, `.env` negado,
  `WebFetch` negado sobre los dominios de YouTube y permiso explícito para `git push` y `curl`. Registra la guardia
  copiada en `.claude/hooks/` (un hook es un programa que revisa cada acción antes de que pase); si el plugin también
  está, corre dos veces y no pasa nada. Nunca `allow` amplios (`Bash(*)`, `Write(*)`) ni `bypassPermissions`.
- **`.mcp.json`**: solo si eligió conectores. Ver [conectores.md](conectores.md).
- **`memoria/`**: la memoria del agente. `voz` (cómo suena), `marca` (qué es el canal), `metas` (qué empuja y cómo se
  mide), `canal` (formato, horas, editor, referentes y «tu normal»), `bitacora` (qué se hizo y cómo le fue),
  `aprendizajes` (lo que ya sabemos, con evidencia), `ideas` (ideas de video con su origen), `videos.csv` (una fila
  por video publicado; la llena `evolucionar`) y `lexico.json` (muletillas y palabras propias que usan los scripts).
- **`trabajo/`**: las entregas. Empieza vacío (`.gitkeep` es un archivo vacío para que git guarde la carpeta).
- **`ESTADO.md`**: dónde va el proyecto. El instalador le agrega una línea cada vez que corre.
- **`env.example`**: la lista de llaves sin valores. La persona copia el archivo como `.env` y llena las suyas.

## Respuestas
`.arquitecto/respuestas.json` es un objeto JSON. Cada clave en MAYÚSCULAS rellena su `«CAMPO»`. Texto, número o
sí/no se pegan tal cual; una lista se escribe como renglones «- …». `FECHA` la pone el instalador (hoy). La clave
`mcpServers` (en minúsculas) es opcional y escribe `.mcp.json`.

```json
{
  "NOMBRE": "Ana",
  "NEGOCIO": "Ahorra con Ana",
  "NOMBRE_AGENTE": "el agente de Ana",
  "IDIOMA": "español",
  "TRATO": "tú",
  "OBJETIVO": "Preparar cada semana el guion, el título con su miniatura y los capítulos de mi video, en mi voz.",
  "PUBLICO": "Mujeres de 25 a 40 años que empiezan a ahorrar y no saben por dónde empezar.",
  "OFERTA": "Videos semanales gratis y una plantilla de presupuesto (supuesto).",
  "MARCA_FRASE": "Finanzas personales sin culpa y con números chicos.",
  "DIFERENCIA": "Explica con sus propias cuentas del mes (supuesto).",
  "MARCA_NO": "No es asesoría de inversión ni promete hacerte rica (supuesto).",
  "CANAL": "@ahorraconana",
  "FORMATO": "hablado a cámara",
  "DURACION_OBJETIVO": "8 a 12 minutos (supuesto)",
  "HORAS_SEMANA": "6 (supuesto; cámbialo cuando lo midas)",
  "DIA_PUBLICACION": "jueves (supuesto)",
  "REFERENTES": ["[FALTA: 3 a 5 canales referentes]"],
  "VOZ_TONO": "Cercana, directa, con humor ligero.",
  "VOZ_SI": ["«vamos por partes»", "ejemplos con números chicos"],
  "VOZ_NO": ["«libertad financiera»", "promesas de dinero rápido"],
  "VOZ_EJEMPLOS": ["[FALTA: la transcripción de un video de Ana que le guste]"],
  "REGLAS": ["El saludo va después del gancho, o no va."],
  "NO_HACER": ["Prometer resultados garantizados.", "Recomendar inversiones concretas."],
  "METAS": ["Publicar un video largo por semana durante 8 semanas."],
  "METRICA_PRINCIPAL": "retención a los 30 segundos de cada video",
  "FRECUENCIA": "cada lunes",
  "FUENTE_METRICAS": "la exporta Ana de YouTube Studio",
  "PUNTO_DE_PARTIDA": "[FALTA: retención a los 30 s de los últimos videos]",
  "EDITOR": "DaVinci Resolve (supuesto)",
  "TRANSCRIPCION": "Whisper local (por instalar)",
  "PPM": "165 (supuesto; se mide solo en tu primera lista de cortes)",
  "CONECTORES": "Ninguno por ahora. Los datos entran porque Ana los pega o exporta de YouTube Studio.",
  "PRIMERA_PIEZA": "el gancho y el empaque (3 títulos con su miniatura) de tu próximo video"
}
```

Si en el plan sale como faltante un campo que no está en la tabla de
[entrevista.md](entrevista.md#de-respuesta-a-campo), la plantilla del plugin quedó a medias: no lo inventes, avísalo
como error del plugin.

## Qué hace el instalador con lo que ya existe
| Caso | Qué hace |
|---|---|
| El archivo no existe | Lo crea |
| Existe y es igual | Nada |
| Existe en `memoria/` o `trabajo/` | **Nada, nunca.** Es de la persona |
| `.gitignore` o `env.example` en la raíz | Agrega solo los renglones que faltan |
| `ESTADO.md` | Lo crea, o le agrega una línea en «Qué se hizo» |
| `.mcp.json` existente | Junta los servidores; los del mismo nombre se reemplazan (con copia) |
| Cualquier otro distinto | Lo pisa, con copia antes en `.respaldo/<fecha-hora>/` |

Se niega si el destino es el plugin, `~`, `~/.claude`, la raíz del disco, hay enlaces simbólicos en el camino, las
respuestas traen algo que parece una llave, o (con `--si`) falta un campo.

## Errores que tumban el agente
Lo mismo que revisa el `revisor`:
1. `CLAUDE.md` de 200 líneas o más, o con un `«CAMPO»` sin rellenar.
2. Un `@memoria/…` que apunta a un archivo que no existe.
3. `settings.json` con `bypassPermissions`, `allow` amplios o sin negar `.env`.
4. `.mcp.json` con una llave escrita en vez de `${VAR}`, o un servidor sin `type`.
5. Falta alguno de los archivos de `memoria/` (los cinco del núcleo más `canal.md`, `ideas.md`, `videos.csv` y
   `lexico.json`).
6. Reglas que contradicen la entrevista (por ejemplo, de usted cuando pidió de tú).
7. Un descargador de video o una página de YouTube presentados como forma de traer datos.
