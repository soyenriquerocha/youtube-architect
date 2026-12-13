<!-- Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com -->
# Cómo exportar la retención de la audiencia en YouTube Studio

Ayuda oficial de YouTube sobre retención: https://support.google.com/youtube/answer/9314415

1. Entra a YouTube Studio (studio.youtube.com) con tu cuenta.
2. Contenido → elige el video.
3. Estadísticas → pestaña Interacción.
4. En «Retención de la audiencia», da clic en «Ver más».
5. Arriba a la derecha, el botón de exportar → «Exportar vista actual» → «Valores separados por comas (.csv)».
6. Se descarga un `.zip` o un `.csv`. Si es `.zip`, ábrelo: el archivo que sirve es el de la tabla (suele llamarse
   «Datos de la tabla» o «Table data»).
7. Pásalo al chat o déjalo en la carpeta del proyecto.

Los nombres de los botones cambian un poco con el tiempo y según el idioma de Studio. Si no los encuentras, busca
«exportar» en la pantalla de estadísticas del video.

## Qué trae el archivo

Dos o tres columnas: la posición en el video (en porcentaje o en tiempo) y la retención absoluta (qué porcentaje de
quienes empezaron sigue viendo). A veces trae también la retención relativa (comparada con otros videos de duración
parecida); el script la ignora porque depende de videos ajenos.

El script no asume nombres exactos de columna: reconoce encabezados en español o inglés, con `,` o `;`, con coma
decimal o con `%`. Necesita al menos 20 puntos (uno cada 5 % del video).

## La duración

Si el eje viene en porcentaje, el script necesita la duración del video (`--duracion 10:24`) para decir segundos. Sin
ella, todo sale en porcentaje del video y el diagnóstico lo marca como faltante.

## Transcripción (opcional)

Si pasas la transcripción del video final (`--transcripcion video.srt`), cada caída trae lo que decías de 6 segundos
antes a 6 después. Sirve muchísimo para saber qué cambiar. Sale igual que en la skill `cortes`: Whisper en tu compu o
los subtítulos de tu propio video desde YouTube Studio.
