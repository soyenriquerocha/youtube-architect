<!-- Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com -->
# Reglas de YouTube para capítulos

Estas reglas son **de YouTube**, no nuestras. Ayuda oficial: https://support.google.com/youtube/answer/9884579

1. El primer capítulo empieza en `0:00`.
2. Hay al menos 3 capítulos.
3. Los tiempos van en orden creciente.
4. Cada capítulo dura 10 segundos o más.

Además, el script revisa que el último capítulo empiece antes de que termine el video (si le das `--duracion`).

## Reglas nuestras (avisos, no errores)

| Regla | Por qué |
|---|---|
| Nombre de 2 a 6 palabras | Con una palabra no dice qué hay; con más de 6 ya es una frase |
| Nombre de 32 caracteres o menos | Es lo que suele caber en la barra del reproductor en un teléfono sin cortarse |
| Dos nombres seguidos casi iguales → «¿fundir?» | Si se llaman igual, probablemente son el mismo tema |
| Capítulos de 40 s o más al proponer | Un capítulo más corto casi nunca es un tema propio (el mínimo de 10 s es de YouTube) |

## Formato del archivo

Un capítulo por renglón, tiempo y nombre separados por un espacio:

```text
0:00 Por qué se pega el arroz
1:42 La olla correcta
4:10 Cuánta agua de verdad
7:35 El reposo que nadie respeta
```

Para videos de una hora o más: `1:02:15 Nombre`.

## Cómo pegarlos

1. YouTube Studio → Contenido → tu video → Detalles.
2. En la descripción, pega el bloque en renglones propios (puede ir al principio o después de un párrafo).
3. Guarda. YouTube tarda unos minutos en mostrar los capítulos en la barra.

Si YouTube no los muestra, casi siempre es una de las 4 reglas de arriba, o que en la descripción hay otra línea con
un tiempo que rompe el orden. También puede pasar que el canal tenga desactivados los capítulos automáticos o que el
video esté marcado para niños; eso se revisa en YouTube Studio.
