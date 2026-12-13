<!-- Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com -->
# Formatos de transcripción y cómo llevar los cortes a tu editor

## Contenido
- Los tres formatos que lee el script
- Cómo sacar la transcripción con Whisper en tu compu
- Cómo bajar los subtítulos de tu propio video en YouTube Studio
- Qué archivos entrega el script
- Cómo importar en DaVinci Resolve, Premiere y CapCut

## Los tres formatos que lee el script

| Formato | Cómo se ve | Trae tiempos por palabra |
|---|---|---|
| SRT | Bloques numerados con `00:00:01,200 --> 00:00:03,900` y el texto | No |
| WebVTT (`.vtt`) | Empieza con `WEBVTT`; tiempos con punto: `00:01.200 --> 00:03.900` | Casi nunca |
| JSON de Whisper | `segments` con `start`, `end`, `text` y, con la opción de palabras, `words` | Sí, si se pidió |

El script detecta el formato por el contenido, no por la extensión. También lee el JSON de whisper.cpp.

Con tiempos por palabra, el script puede cortar una muletilla a media frase. Sin ellos, solo corta segmentos que son
muletilla entera y marca el resto como dudoso.

## Whisper en tu compu

Whisper es un programa gratuito que transcribe audio en tu propia computadora: https://github.com/openai/whisper

1. Instala Python 3 y `ffmpeg` (en Mac: `brew install ffmpeg`).
2. Instala Whisper: `pip install -U openai-whisper`.
3. Transcribe con tiempos por palabra:

```bash
whisper "mi-grabacion.mp4" --language es --model small --word_timestamps True --output_format json --output_dir trabajo/2026-12-12-cortes-mi-video
```

`small` va bien en una laptop; `medium` es más preciso y más lento. Tu audio nunca sale de tu compu.

## Subtítulos de tu propio video en YouTube Studio

Si ya subiste el video (aunque sea privado) y YouTube generó subtítulos:
YouTube Studio → Contenido → tu video → Subtítulos → el idioma → menú de tres puntos → Descargar → `.srt` o `.vtt`.
Solo funciona con tus videos. Nunca se bajan subtítulos ni videos de otros canales.

## Qué entrega el script

| Archivo | Qué es |
|---|---|
| `cortes.json` | Todos los cortes con tipo, inicio, fin, certeza y texto; el resumen con segundos ahorrados y ritmo |
| `cortes.edl` | EDL CMX3600 con los tramos que **se conservan**, a los cuadros por segundo de `--fps` |
| `marcadores.csv` | Un marcador por corte: `nombre,inicio,duracion,nota` con tiempos `HH:MM:SS:FF` |
| `tiempos.txt` | La lista legible: `de 1:02.4 a 1:04.1 · silencio` |

## Importar en tu editor

**DaVinci Resolve.** Archivo → Importar → Línea de tiempo → elige `cortes.edl`. Cuando pregunte por el medio,
señala tu grabación. Para ver los cortes como marcas sin cortar: en la línea de tiempo, clic derecho en la regla →
Importar marcadores (algunas versiones piden EDL de marcadores; en ese caso usa `tiempos.txt` a mano).

**Premiere Pro.** Archivo → Importar → `cortes.edl`. Premiere crea una secuencia con los tramos que se conservan;
vuelve a enlazar el medio si lo pide. Los cuadros por segundo de la EDL deben coincidir con tu secuencia (`--fps`).

**CapCut y otros.** No importan EDL. Usa `tiempos.txt`: ve corte por corte y usa «Dividir» en cada inicio y fin.

Si tu grabación es a 24, 25 o 60 cuadros por segundo, corre el script con `--fps` igual al de tu proyecto.
