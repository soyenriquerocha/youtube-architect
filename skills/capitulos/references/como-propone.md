<!-- Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com -->
# Cómo propone el script dónde cambia el tema

1. **Candidatos.** Cada inicio de oración es un posible capítulo.
2. **Antes y después.** Para cada candidato junta las palabras de contenido (sin artículos ni muletillas) dichas en
   los 45 segundos anteriores y en los 45 siguientes, y compara las dos bolsas (similitud coseno: 1 si usan las mismas
   palabras en la misma proporción, 0 si no comparten ninguna).
3. **Profundidad.** Un cambio de tema se ve como un valle: el parecido baja en ese punto frente a los picos de cada
   lado. Mientras más hondo el valle, más probable el cambio.
4. **Marcador.** Si la oración arranca con una frase de transición («ahora», «lo siguiente», «por último»…), suma.
5. **Pausa.** Una pausa antes de la oración suma un poco, hasta 2 segundos.
6. **Puntaje** = 0.55 × profundidad + 0.25 × marcador + 0.20 × pausa.
7. **Cuántos.** Uno cada 2.5 minutos, entre 3 y 12, o los que pidas con `--cuantos`.
8. **Elección.** Toma el de mayor puntaje, descarta los que quedan a menos de 40 s de él y del inicio, y repite.
   `0:00` siempre entra.

## Por qué estos valores

- **Ventanas en segundos, no en segmentos:** los segmentos de Whisper miden desde 1 hasta 30 segundos; contar
  segmentos compararía tramos de tamaños muy distintos.
- **45 segundos:** a ritmo normal son unas 120 palabras, suficiente para que el vocabulario de un tema se repita.
- **0.55 / 0.25 / 0.20:** el cambio de vocabulario es la señal principal; la frase de transición la confirma; la pausa
  sola engaña porque también hay pausas dentro de un tema.
- **Uno cada 2.5 minutos:** da entre 4 y 8 capítulos en videos de 10 a 20 minutos.
- **40 segundos mínimos:** un tramo más corto casi nunca es un tema propio.

Son valores de partida. Si tus videos cambian de tema más seguido, usa `--cuantos` o `--minimo`.

Videos de menos de 2 minutos: el script no propone capítulos («muy corto para capítulos»).
