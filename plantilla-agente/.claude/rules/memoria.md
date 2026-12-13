---
paths:
  - "memoria/**"
---

# Reglas para `memoria/`

Se cargan cuando tocas algo dentro de `memoria/`.

- `memoria/` solo cambia con el «sí» de «NOMBRE». Los subagentes proponen; no escriben aquí.
- `videos.csv`: una fila por video publicado, con estas columnas fijas y en este orden:
  `fecha_publicacion,video,titulo,formato,duracion_s,gancho_tipo,titulo_forma,ctr_pct,retencion_30s_pct,retencion_gancho_pct,apv_pct,vistas_7d,fuente,carpeta`.
  Los valores sin dato quedan vacíos, nunca inventados. `fuente` dice de dónde salió cada número y de qué fecha.
- `ideas.md`: una fila por idea, con de dónde salió (un comentario, un referente, la bitácora) y su estado.
- `lexico.json`: solo listas de palabras y pesos; nunca datos personales.
- `canal.md`: lo marcado «(supuesto)» se corrige con datos reales; «Tu normal» solo lo llena `evolucionar` con 6
  videos o más.
- Lo que se desmiente en `aprendizajes.md` se mueve a «No funciona», no se borra.
