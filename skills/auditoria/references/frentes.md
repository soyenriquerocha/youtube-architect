<!-- Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com -->
# Los 5 frentes de la auditoría

Todos los umbrales son valores de partida nuestros, no una medición. El canal se compara consigo mismo.
`--ultimos 12` (por defecto) toma los 12 videos más recientes: unos tres meses de un canal semanal, suficiente para
ver una costumbre y no una racha.

| # | Frente | Número | `bien` | `atención` | `urgente` |
|---|---|---|---|---|---|
| 1 | `empaque` | Mediana del puntaje de `titulo.mjs` de los últimos títulos | 75 o más | 50 a 74 | menos de 50 |
| 2 | `arranque` | Veredicto de `gancho.mjs` de los primeros 20 s de 4 videos | 3 o más en «listo» o «a pulir» | el resto | 3 o más en «rehacer» |
| 3 | `ritmo` | Variación de los días entre publicaciones (desviación ÷ media) | 0.35 o menos | de 0.35 a 0.8 | más de 0.8 |
| 4 | `rendimiento` | Vistas de cada video contra la mediana del canal | hay algún destacado | sin destacados y hundidos < 1/3 | hundidos ≥ 1/3 |
| 5 | `retencion` | Lo pone el subagente `analista-de-retencion` o la skill `retencion` | | | |

## 1. Empaque
Los títulos de los últimos videos pasan por el mismo revisor de la skill `empaque`. Si la tabla trae CTR, se reporta
video por video junto a su puntaje, sin veredicto propio: el CTR depende también de la miniatura y de dónde se
mostró el video.

## 2. Arranque
Necesita la transcripción de los primeros 20 s de 4 videos (20 s cubren el gancho con margen). Sin eso, el frente
dice `falta`.

## 3. Ritmo
Mide la constancia, no la cantidad. 0.35 de variación es publicar «casi siempre con la misma separación»; 0.8 es
publicar por rachas. También da la mediana de días entre videos y el hueco más largo.

## 4. Rendimiento
Solo videos largos (más de 3 minutos) con 10 días o más publicados. Se calcula la mediana de vistas.
- **Destacado:** 2 veces la mediana o más. (Más bajo que el 2.5 de `referentes` porque aquí la persona conoce el
  contexto de cada video y puede descartar a mano.)
- **Hundido:** la mitad de la mediana o menos. Un tercio de hundidos ya es patrón y no mala suerte.

Además cuenta cuántos destacados y hundidos hay por forma de título y por duración (`<5`, `5-10`, `10-20`, `>20`
minutos).

## 5. Retención
Sale del CSV de retención de cada video (YouTube Studio → el video → Estadísticas → Retención de la audiencia →
exportar). Lo analiza el subagente o la skill `retencion`.

## Cómo exportar la tabla de YouTube Studio
1. YouTube Studio → Estadísticas → **Modo avanzado** (arriba a la derecha).
2. Pestaña **Contenido** o **Video**, rango «Desde siempre» o los últimos 365 días.
3. Botón de descarga → **Valores separados por comas (.csv)**. Baja un ZIP; usa el archivo «Datos de la tabla».

El script reconoce las columnas por nombre, en español o en inglés: título, fecha de publicación, vistas, duración,
impresiones y CTR. Si una columna no aparece, ese dato queda vacío.

## Formato de `datos.json` (lo deja `traer`)
```json
{ "consultado": "2026-12-12", "fuente": "YouTube Data API v3", "unidades": 3,
  "canales": [ { "id": "UC…", "nombre": "…", "videos": [ { "id": "…", "titulo": "…", "publicado": "2026-11-30T…",
  "duracion_s": 640, "vistas": 1830 } ] } ] }
```

## El experimento
Cinco renglones: hipótesis («si…, entonces…»), qué cambia en los próximos videos, qué número lo mide, contra qué valor
de hoy, fecha de revisión (hoy + 28 días). Una sola cosa a la vez: si cambias tres, no sabrás cuál funcionó.
