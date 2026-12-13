<!-- Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com -->
# Las 5 lecturas y qué probar

## 1. Gancho

El script busca la **rodilla**: el punto donde la caída del arranque se calma y la curva empieza a gotear despacio.
Así mide cuánto dura **tu** gancho, en vez de suponer un segundo fijo.

- `asienta_en`: en qué segundo (o porcentaje) se calma.
- `queda`: qué porcentaje de gente sigue ahí.
- `a_los_30s`: el dato que también muestra Studio.
- Veredicto: `firme`, `flojo` o `roto`. Con tu normal (`--base`): firme si quedas dentro de 5 puntos o arriba, flojo
  hasta 15 puntos abajo, roto más abajo. Sin tu normal, valores de partida: firme desde 70, flojo de 55 a 69, roto
  debajo de 55. Estos valores son nuestros, no de YouTube; se reemplazan por tu mediana en cuanto tienes 6 videos.

Qué probar si está flojo o roto: que el gancho cumpla la promesa del título en la primera frase, quitar el saludo,
enseñar el resultado antes (skill `guion`).

## 2. Caídas

Tramos cortos (hasta 3 puntos del export) que pierden bastante más que el goteo normal del video. Salen las 3
mayores, con inicio, fin y cuánto se pierde. Con transcripción, `se_decia` trae lo que decías ahí.

Qué probar: casi siempre la causa está unos segundos **antes** de la caída (la gente tarda en irse). Busca una
explicación larga, un cambio de tema sin puente, una pantalla sin nada que ver, o un pedido a mitad del video.

## 3. Regresos

Puntos donde la curva **sube**: gente que regresa a ver otra vez ese momento. Es buena señal. Di qué pasaba ahí; quizá
merece un short (skill `shorts`) o un video propio.

## 4. Desgaste

Qué tan rápido se va la gente en el medio del video, en puntos perdidos por cada 10 % del video (así se comparan
videos de distinta duración). `plano` menos de 3, `normal` de 3 a 6, `empinado` más de 6. Los regresos no cuentan.

Qué probar si está empinado: bloques más cortos, puentes entre bloques, algo nuevo en pantalla cada pocos segundos.

## 5. Salida

Cuánta gente se va en el último 8 % del video. `se_nota` si se van más del doble de lo que el desgaste predice para
ese tramo.

Qué probar: anunciar el cierre después del remate, no antes; una sola salida hacia otro video.

## La palanca

El script elige una sola, en este orden: gancho `roto` → la caída mayor → salida que `se_nota` → desgaste
`empinado`. Si nada destaca, la palanca es el gancho (siempre es lo que más gente ve).

Toda palanca se entrega con: el cambio, cómo se va a medir (por ejemplo, «`queda` del gancho en el próximo video») y
cuándo revisarlo (por ejemplo, a los 7 días de publicado).
