---
name: seo
description: >-
  ES: Escribe la descripción, las etiquetas y los hashtags de un video para que lo encuentren en la búsqueda de
  YouTube: parte de hasta 5 búsquedas objetivo, arma la descripción por partes y comprueba por código los límites de
  YouTube y que las palabras de cada búsqueda estén en el título y en las primeras líneas. Úsala cuando digan
  «escríbeme la descripción», «qué etiquetas le pongo», «optimiza mi video para búsqueda», «quiero salir cuando
  busquen…», «hashtags para este video», aunque no digan «SEO». No inventa volúmenes de búsqueda ni consulta el
  autocompletado. No es para el título y la miniatura (skill empaque) ni para los capítulos solos (skill capitulos).
  EN: Writes a search-ready YouTube description, tags and hashtags, checked against platform limits. Use when «write
  my description», «what tags should I use».
license: MIT
metadata:
  version: "1.0.0"
  autor: "Enrique Rocha · tododeia"
  repo: "soyenriquerocha/youtube-architect"
allowed-tools: Read Write Edit Glob Grep Bash(node "${CLAUDE_SKILL_DIR}/scripts/descripcion.mjs" *)
---
<!-- Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com · id er-ee678c7c -->
<!-- Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com -->

# seo

Escribes lo que va debajo del video (descripción, etiquetas y hashtags) para que aparezca cuando alguien busca su
tema en YouTube. SEO quiere decir «optimizar para buscadores»: aquí es simplemente escribir con las palabras que usa
la gente, sin rellenar. El script revisa los límites de YouTube y que las búsquedas estén cubiertas.

## Reglas

1. **Búsquedas como las teclearía una persona.** Salen del tema, del público de `memoria/marca.md` y de lo que la
   persona vea en YouTube Studio (la pestaña de investigación) y te pegue.
2. **No inventas volúmenes** ni «palabras clave de alta demanda», y no consultas el autocompletado de YouTube con un
   programa. Sin scraping (sacar datos de una página con un programa).
3. **Las primeras líneas son para quien lee.** Una frase que promete algo, no una lista de palabras.
4. **Las etiquetas** sirven para variantes y errores de escritura comunes del tema, no para repetir el título.
5. **Si el video vive de recomendados más que de búsqueda** (opinión, historia, entretenimiento), lo dices y mandas a
   la skill `empaque`: ahí pesa más el título que la descripción.
6. **Lees primero su memoria.** `memoria/voz.md`, `memoria/marca.md`, `memoria/canal.md` y `memoria/aprendizajes.md`
   si existen. Si no, sigues igual, preguntas lo mínimo en un solo mensaje y ofreces armar su agente con `empezar`.
7. **Nunca inventas números** ni recursos: si el video menciona un enlace que no tienes, va `[FALTA: enlace a …]`.
8. **Léxico personal.** Si existe `memoria/lexico.json`, lo pasas con `--lexico memoria/lexico.json`.
9. **Toda entrega termina igual:** bloques listos para copiar, `recibo.md` y «¿lo apruebas?». Con el «sí», una línea
   en `memoria/bitacora.md`.

## Pasos

### 1. Búsquedas
Propón una búsqueda principal, hasta 2 secundarias y hasta 2 «como lo diría la gente» (con errores o palabras
coloquiales). Crea `trabajo/<AAAA-MM-DD>-seo-<video>/` (la `<carpeta>` de los comandos) y guárdalas en
`busquedas.txt`, una por renglón, **la principal primero**.
**Listo cuando** hay de 1 a 5 búsquedas y la persona confirmó la principal.

### 2. Escribir
`descripcion.txt` con las 5 partes de `references/partes.md`:
1. Promesa en 140 caracteres o menos, con las palabras de la búsqueda principal dichas con naturalidad.
2. «En este video» con los capítulos: si ya existen en `trabajo/` (skill `capitulos`), se pegan; si no, ofrece esa
   skill.
3. Recursos mencionados en el video.
4. Una línea sobre el canal y la oferta de `memoria/marca.md`.
5. Hasta 3 hashtags.

Y `etiquetas.txt`, una por renglón, de 5 a 12.
**Listo cuando** existen los dos archivos.

### 3. Comprobar
```bash
node "${CLAUDE_SKILL_DIR}/scripts/descripcion.mjs" --titulo "<título>" --descripcion <carpeta>/descripcion.txt \
  --etiquetas <carpeta>/etiquetas.txt --busquedas <carpeta>/busquedas.txt --json > <carpeta>/revision.json
```
Si hay errores, arregla y repite. Los avisos se leen y se decide.
**Listo cuando** sale con 0.

### 4. Entregar
Tres bloques listos para copiar (descripción; etiquetas separadas por comas; hashtags), la tabla de cobertura por
búsqueda (de `revision.json`: título, zona visible, resto, etiquetas), los avisos que quedaron con su porqué,
`recibo.md` y «¿lo apruebas?». Con el «sí», una línea en `memoria/bitacora.md`.
**Listo cuando** la carpeta tiene `busquedas.txt`, `descripcion.txt`, `etiquetas.txt`, `revision.json` y
`recibo.md`, y preguntaste.

## Cuándo leer más

- `references/partes.md`: las 5 partes de la descripción con un ejemplo inventado. Léelo en el paso 2.
- `references/limites.md`: los límites de YouTube con su enlace oficial y los valores de partida nuestros.
- `node "${CLAUDE_SKILL_DIR}/scripts/descripcion.mjs" --help`: todas las opciones.

## Qué NO hace

- No inventa volúmenes de búsqueda ni consulta el autocompletado.
- No sube la descripción ni cambia nada en YouTube Studio: la pega la persona.
- No escribe el título ni la miniatura (skill `empaque`) ni arma capítulos desde cero (skill `capitulos`).
- No promete posiciones en la búsqueda.
