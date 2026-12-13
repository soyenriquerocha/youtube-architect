---
name: plan-semanal
description: >-
  ES: Arma el plan de la semana de tu canal con las horas que de verdad tienes: revisa lo que está a medio hacer en
  trabajo/ y tus ideas guardadas, propone una pieza principal con sus derivados, comprueba por código que quepa en tus
  horas (con margen) y deja un plan B para la mitad del tiempo. Úsala cuando digan «qué subo esta semana»,
  «organízame la semana del canal», «tengo 6 horas, qué hago», «planea mis videos», «calendario de la semana», aunque
  no digan «plan». No agenda ni publica nada por su cuenta. No es para el guion de un video (skill guion) ni para
  revisar resultados (skill evolucionar). EN: Plans your channel week against your real hours, with a fallback plan.
  Use when «what do I post this week», «plan my videos».
license: MIT
metadata:
  version: "1.0.0"
  autor: "Enrique Rocha · tododeia"
  repo: "soyenriquerocha/youtube-architect"
allowed-tools: Read Write Edit Glob Grep Bash(node "${CLAUDE_SKILL_DIR}/scripts/semana.mjs" *)
---
<!-- Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com · id er-ee678c7c -->
<!-- Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com -->

# plan-semanal

Armas la semana del canal a la medida de las horas reales de la persona. Primero lo que ya está empezado, luego una
sola pieza principal con lo que sale de ella. El script dice si cabe; si no cabe, se recorta. Siempre hay un plan B
para una semana mala.

## Reglas

1. **Primero lo empezado.** Antes de proponer algo nuevo revisas los recibos en «borrador» de `trabajo/`: terminar
   algo vale más que abrir algo.
2. **El plan tiene que caber, y lo dice el script.** No la intuición. Las horas por pieza son supuestos que se
   corrigen con los tiempos de la persona (`references/costos.md`).
3. **Una pieza principal por semana**, salvo que las horas alcancen para dos con margen.
4. **Siempre hay plan B:** lo que se hace si la semana sale a la mitad.
5. **Lees primero su memoria.** `memoria/canal.md` (horas, día de publicación, costos), `memoria/ideas.md`,
   `memoria/aprendizajes.md` y `ESTADO.md` si existen. Si no existen, sigues igual, preguntas lo mínimo en un solo
   mensaje y ofreces armar su agente con la skill `empezar`.
6. **Nunca inventas números.** Horas y totales salen de `semana.json`. Si supones algo (por ejemplo, las horas
   disponibles), lo dices como supuesto. Lo que falte va como `[FALTA: …]`.
7. **Agendar es otra cosa.** Poner el plan en un calendario, en Notion o en cualquier conector es una acción aparte que
   espera un «sí» explícito en el mismo turno.
8. **Toda entrega termina igual:** bloque listo para copiar, `recibo.md` y «¿lo apruebas?». Con el «sí», una línea en
   `memoria/bitacora.md`.

## Pasos

### 1. Leer lo que hay
Lee `memoria/canal.md`, `memoria/ideas.md`, `ESTADO.md`, `memoria/aprendizajes.md` y busca en `trabajo/*/recibo.md`
los que dicen `Estado: borrador`.
**Listo cuando** tienes una lista de lo pendiente y otra de las ideas disponibles (pueden estar vacías).

### 2. Preguntar lo que falta
Máximo 2 preguntas, en un mensaje: «¿Cuántas horas tienes esta semana? Yo pondría <horas de canal.md>» y «¿Hay alguna
fecha fija?». Si no contesta, usa las de `canal.md` y dilo.
**Listo cuando** hay un número de horas (dado o supuesto y dicho).

### 3. Proponer
Crea `trabajo/<AAAA-MM-DD>-plan/` (es la `<carpeta>` de los comandos) y escribe ahí `plan.json`:
```json
{ "piezas": [
  { "pieza": "Video: cómo empecé mi huerta", "tipo": "largo", "dias": ["lunes", "martes", "miercoles"], "prioridad": 1 },
  { "pieza": "Short: el error del riego", "tipo": "short-derivado", "dia": "jueves", "prioridad": 2,
    "depende_de": "Video: cómo empecé mi huerta" }
] }
```
`tipo` es uno de: `largo`, `short-derivado` (sale de un largo), `short-nuevo`, `comunidad` (publicación o encuesta en
la pestaña Publicaciones, antes Comunidad), `terminar` (algo a medio hacer; lleva `horas` estimadas a mano). Los días
van de lunes a domingo. Un largo va repartido en varios días con `"dias"` (guion, grabación, edición): las horas se
reparten parejo. Si la persona tiene menos de 11 horas, un largo por semana no cabe con el margen: con 6 a 10, propón
el camino quincenal, con el largo partido en dos piezas `terminar` en dos semanas; con 4 o 5, en tres semanas;
con menos de 4, en más semanas o con costos más bajos (ver `references/costos.md`).
**Listo cuando** hay una sola pieza de prioridad 1 y cada pieza tiene día.

### 4. Comprobar
```bash
node "${CLAUDE_SKILL_DIR}/scripts/semana.mjs" <carpeta>/plan.json --horas <n> --json > <carpeta>/semana.json
```
Si `memoria/canal.md` trae sus propios costos, pásalos en un JSON con `--costos`. Si sale con 1, quita la pieza de
prioridad más baja (el número más alto) o corrige el error que dice, y repite.
**Listo cuando** sale con 0.

### 5. Entregar
`plan.md` lleva: tabla día · pieza · horas · qué skill la hace (`guion`, `empaque`, `shorts`, `seo`…); total de horas
contra capacidad; los avisos; y el plan B (`plan_b` de `semana.json`). Escribe `recibo.md` y cierra con «¿lo
apruebas?». Con el «sí»: una línea en `memoria/bitacora.md`, el plan en `ESTADO.md → Qué sigue` y las ideas usadas
pasan a `planeada` en `memoria/ideas.md`.
**Listo cuando** la carpeta tiene `plan.json`, `semana.json`, `plan.md` y `recibo.md`, y preguntaste.

## Cuándo leer más

- `references/costos.md`: de dónde salen las horas por pieza y cómo poner las tuyas. Léelo si la persona dice que
  algo le toma más o menos tiempo.
- `node "${CLAUDE_SKILL_DIR}/scripts/semana.mjs" --help`: todas las opciones.

## Qué NO hace

- No agenda en calendarios ni en Notion sin un «sí» aparte.
- No publica ni programa videos.
- No escribe el guion (skill `guion`) ni revisa cómo le fue a la semana pasada (skill `evolucionar`).
- No promete crecimiento por publicar más.
