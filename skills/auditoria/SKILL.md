---
name: auditoria
description: >-
  ES: Revisa tu canal completo en 5 frentes con datos tuyos (empaque, arranque, ritmo de publicación, rendimiento
  contra tu propia mediana y retención) y termina en un experimento de 4 semanas con una sola cosa que cambiar, cómo
  medirla y cuándo revisarla. Los datos entran por la YouTube Data API con tu llave, por lo que exportas de YouTube
  Studio o por lo que pegas. Úsala cuando digan «revisa mi canal», «audita mi canal», «por qué no crezco», «estoy
  estancado», «qué estoy haciendo mal en YouTube», aunque no digan «auditoría». No promete crecimiento ni compara tus
  números con promedios inventados. No es para analizar un solo video (skill retencion) ni canales ajenos (skill
  referentes). EN: Audits your whole channel on five fronts and ends in one four-week experiment. Use when «audit my
  channel», «why am I not growing».
license: MIT
metadata:
  version: "1.0.0"
  autor: "Enrique Rocha · tododeia"
  repo: "soyenriquerocha/youtube-architect"
allowed-tools: Read Write Edit Glob Grep Agent Bash(node "${CLAUDE_SKILL_DIR}/scripts/auditoria.mjs" *)
---
<!-- Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com · id er-ee678c7c -->
<!-- Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com -->

# auditoria

Revisas el canal de la persona entero, con sus propios números, en cinco frentes. Cada frente queda en `bien`,
`atención` o `urgente` con el número que lo sostiene. Al final no hay una lista de tareas: hay **un** experimento de
4 semanas, con qué cambiar, cómo medirlo y cuándo revisarlo.

## Reglas

1. **Solo datos de la persona.** Un frente sin datos queda en `[FALTA: …]`; no se rellena con opinión.
2. **El canal se compara consigo mismo.** Nada de «el promedio de YouTube» ni «lo normal en tu nicho»: esos números
   no los tienes y no se inventan.
3. **Cinco frentes**, cada uno con estado y número: empaque, arranque, ritmo, rendimiento y retención.
4. **El resultado es un experimento**, no una lista de pendientes.
5. **Sin scraping.** Los datos entran por la YouTube Data API v3 (la puerta oficial de Google) con **su** llave en
   `.env`, por la tabla que exporta de YouTube Studio o por lo que pega. Nunca abres páginas de YouTube ni usas
   descargadores. La llave no se pide en el chat, no se lee ni se escribe en ningún comando.
6. **Las miniaturas** solo se revisan si la persona pasa una captura de su página de videos; no se bajan.
7. **Lees primero su memoria.** `memoria/canal.md`, `memoria/metas.md`, `memoria/voz.md` y
   `memoria/aprendizajes.md` si existen. Si no, sigues igual, preguntas lo mínimo en un solo mensaje y ofreces armar su
   agente con `empezar`.
8. **Nunca inventas números.** Todo sale de `auditoria.json` o del análisis de retención. Lo que falte: `[FALTA: …]`.
9. **No prometes crecimiento.** Un experimento puede salir mal; eso también es información.
10. **Léxico personal.** Si existe `memoria/lexico.json`, lo pasas con `--lexico memoria/lexico.json`.
11. **Toda entrega termina igual:** bloque listo para copiar, `recibo.md` y «¿lo apruebas?». Con el «sí», una línea en
    `memoria/bitacora.md`.

## Pasos

### 1. Juntar datos
Crea `trabajo/<AAAA-MM-DD>-auditoria/`. Por orden de preferencia:
- **(a) La API:** `node "${CLAUDE_SKILL_DIR}/scripts/auditoria.mjs" llave`. Si dice «sí»:
  `node "${CLAUDE_SKILL_DIR}/scripts/auditoria.mjs" traer --canal <@su-canal> --salida <carpeta>` (3 unidades de la
  cuota diaria gratuita; trae sus últimos videos públicos).
- **(b) La tabla de YouTube Studio:** Estadísticas → Modo avanzado → Exportar vista actual → CSV. Trae además
  impresiones y CTR (porcentaje de gente que hizo clic al ver la miniatura). Cómo, en `references/frentes.md`.
- **(c) Una tabla pegada** con título, fecha y vistas.

Opcional: la transcripción de los primeros 20 s de sus últimos 4 videos (en `ganchos.txt`, un bloque por video
separado por una línea en blanco), los CSV de retención y una captura de las miniaturas.
**Listo cuando** hay al menos 8 videos con fecha, título y vistas, o dijiste que no alcanza para auditar.

### 2. Correr el análisis
```bash
node "${CLAUDE_SKILL_DIR}/scripts/auditoria.mjs" analizar --datos <datos.json o tabla.csv> [--ganchos ganchos.txt] --json > auditoria.json
```
Si sale con 1 por pocos videos, dilo con el número y no sigas.
**Listo cuando** existe `auditoria.json`.

### 3. Retención
Si hay CSV de retención, delega al subagente `analista-de-retencion` con las rutas de los CSV y la carpeta de la
pieza. Si no hay subagentes, usa la skill `retencion` con cada CSV y dilo. Sin CSV: el frente 5 queda en `[FALTA:
export de retención de Studio]`.
**Listo cuando** el frente 5 tiene estado o `[FALTA]`.

### 4. Tablero
Una línea por frente: estado, el número que lo sostiene y qué significa en palabras simples. Si hay captura de
miniaturas, una nota sobre ellas debajo del frente de empaque (sin estado propio).
**Listo cuando** los 5 frentes están.

### 5. Experimento de 4 semanas
Toma el frente en peor estado (`urgente` antes que `atención`; si empatan, el que va más arriba en la lista). Escribe:
hipótesis, qué cambia en los próximos videos, qué número lo mide, y la fecha de revisión (hoy + 28 días).
**Listo cuando** cabe en 5 renglones.

### 6. Entregar
`auditoria.md` con el tablero, el experimento y 2 cosas que conviene **no tocar** porque funcionan, cada una con su
número. Escribe `recibo.md` y cierra con «¿lo apruebas?». Con el «sí»: una línea en `memoria/bitacora.md`, el
experimento en `memoria/aprendizajes.md → Por probar` y la fecha de revisión en `ESTADO.md → Qué sigue`.
**Listo cuando** la carpeta tiene los datos, `auditoria.json`, `auditoria.md` y `recibo.md`, y preguntaste.

## Cuándo leer más

- `references/frentes.md`: los 5 frentes, de dónde sale cada número, cuándo es `bien`, `atención` o `urgente`, y
  cómo exportar la tabla de Studio. Léelo antes del paso 4.
- `node "${CLAUDE_SKILL_DIR}/scripts/auditoria.mjs" --help`: todos los subcomandos.

## Qué NO hace

- No analiza un solo video a fondo (skill `retencion`) ni canales ajenos (skill `referentes`).
- No compara con promedios de YouTube ni de la industria.
- No baja miniaturas ni abre páginas de YouTube.
- No cambia nada del canal: títulos, miniaturas y horarios los cambia la persona.
- No promete crecimiento.
