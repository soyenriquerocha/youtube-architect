---
paths:
  - "trabajo/**"
---

# Reglas para `trabajo/`

Se cargan cuando tocas algo dentro de `trabajo/`.

## Cada pieza en su carpeta
- Una carpeta por entrega: `trabajo/<AAAA-MM-DD>-<pieza>/` (fecha de hoy y un nombre corto en minúsculas con guiones,
  por ejemplo `trabajo/«FECHA»-primera-pieza/`).
- Adentro: el entregable y un `recibo.md`. Si hay versiones, `v1`, `v2`… en el nombre del archivo; no se pisa la
  anterior.
- Una pieza aprobada no se edita: si cambia, se hace una nueva versión y se dice por qué.

## El recibo (`recibo.md`)
```markdown
# Recibo · <pieza>
Fecha: <AAAA-MM-DD> · Estado: borrador | aprobado (<AAAA-MM-DD>) | descartado
Qué es: <una línea>
Para qué: <la meta de memoria/metas.md que empuja>
Datos que usé: <de dónde salió cada número, con fecha: «lo pegó «NOMBRE»», «export del <fecha>», «conector X»>
Supuestos: <lo que supuse y por qué>
Falta: <cada [FALTA: …] que quedó, o «nada»>
Siguiente paso: <qué hace «NOMBRE» con esto>
```

## Lo de YouTube
- Una carpeta por pieza: `trabajo/<AAAA-MM-DD>-<tipo>-<video>/`. `<tipo>` es uno de `guion`, `empaque`, `cortes`,
  `capitulos`, `retencion`, `referentes`, `shorts`, `comentarios`, `plan`, `seo`, `auditoria`, `evolucion` o `demo`;
  `<video>` es un nombre corto en minúsculas con guiones, el mismo en todas las piezas del mismo video.
- El recibo de una pieza de video agrega dos renglones: `Video: <video>` y
  `Rasgos: gancho=<tipo>; titulo_forma=<forma>; duracion_s=<n>; formato=<largo|short>` (solo lo que se sepa). Los lee
  `evolucionar` para llenar `memoria/videos.csv`.
- Lo que va a decirse en voz alta se escribe para el oído: frases de 22 palabras o menos y números redondeados.
- Toda cifra en un guion lleva `[fuente: …]`, `[dato propio]` o `[FALTA: …]`.
- Antes de entregar: se corrió el script de la skill y su salida `--json` quedó guardada en la carpeta.
- Nada de `trabajo/` se sube ni se publica desde aquí.

## Nunca
- Publicar, mandar o gastar desde aquí sin el «sí» del mismo turno.
- Guardar llaves, contraseñas ni datos personales de terceros que no hagan falta.
