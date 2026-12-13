<!-- Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com -->
# Los 6 cajones de comentarios

El script asigna cajón contando señales (palabras y frases del léxico en español). Cuando dos cajones empatan o no hay
ninguna señal, marca `dudoso: true` y decides tú. La prioridad va de lo que más cuesta equivocar a lo que menos:

`sensible` → `ruido` → `correccion` → `idea` → `pregunta` → `agradecimiento` → `sin-cajon`

Por eso «no puedo más con mis deudas, ¿qué hago?» es `sensible` aunque sea pregunta.

| Cajón | Señales típicas | Qué se hace |
|---|---|---|
| `pregunta` | «?», «cómo», «cuál», «dónde», «alguien sabe», «se puede» | Se contesta. La más repetida se propone para fijar |
| `idea` | «haz un video», «parte 2», «podrías hacer», «un video sobre» | Se agradece sin prometer fecha; se ofrece guardarla en `memoria/ideas.md` |
| `correccion` | «en realidad», «te equivocaste», «ojo que», «de hecho» | Se revisa si tiene razón. Si sí: se agradece y se corrige. Si no: se explica con calma |
| `agradecimiento` | «gracias», «me sirvió», «excelente», «saludos desde» | Opcional: un agradecimiento corto a los 5 con más «me gusta» |
| `critica-con-razon` | No la detecta el script: sale de releer `correccion` y `ruido` | Se contesta reconociendo el punto, sin ponerse a la defensiva |
| `ruido` | Enlaces externos, «whatsapp», «inversión», «gané», insultos, solo emojis, el mismo texto 3 veces | No se contesta |

Además, `sensible` (salud mental, dinero, temas legales, «no puedo más») va arriba de todo en la entrega, **sin
respuesta redactada**: la contesta la persona.

## Pregunta más repetida
El script agrupa preguntas parecidas cuando comparten al menos el 60 % de sus palabras de contenido (contadas sobre la
más corta). Así «¿qué micrófono usas?» y «¿cuál micrófono usas para grabar?» caen juntas, pero «¿qué cámara usas?» no.

## Cómo pegar los comentarios
Uno por renglón. Si quieres, con el nombre y los «me gusta» separados por ` | `:

```text
Lupita Torres | 12 | ¿Qué micrófono usas? Se escucha muy claro
Gracias, me sirvió muchísimo para mi tarea
Beto R. | 3 | Haz un video sobre cómo guardar las semillas
```

Si el renglón no trae ` | `, todo es texto y el nombre queda vacío.

## Formato de `datos.json` (lo deja `traer`)
```json
{ "consultado": "2026-12-12", "video": "abc123XYZ00",
  "comentarios": [ { "autor": "Nombre visible", "texto": "…", "me_gusta": 4, "respuestas": 1, "publicado": "2026-12-10T…" } ] }
```

## Respuestas (lo revisa `medir`)
- 2 oraciones como máximo y 220 caracteres como máximo: se leen completas sin tocar «más».
- La primera oración ya contesta. La segunda es opcional (una pregunta de vuelta o un dato extra).
- En la voz de `memoria/voz.md`: si ella no usa emojis, tú tampoco.

Ejemplo inventado:
| comentario | respuesta |
|---|---|
| ¿Qué micrófono usas? | Uno de solapa con cable, de los baratos. Lo importante es grabar en un cuarto con cortinas. |
