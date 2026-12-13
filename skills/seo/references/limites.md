<!-- Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com -->
# Límites que revisa `descripcion.mjs`

## Reglas de YouTube (si fallan, es error y sale 1)

| Qué | Límite | Fuente |
|---|---|---|
| Título | 100 caracteres | Ayuda de YouTube al subir un video |
| Descripción | 5 000 caracteres | Ayuda de YouTube al subir un video |
| Signos `<` y `>` en la descripción | No se permiten | YouTube los rechaza al guardar |
| Etiquetas | 500 caracteres en total | https://support.google.com/youtube/answer/146402 |
| Hashtags | Más de 60 y YouTube ignora todos los del video | https://support.google.com/youtube/answer/6390658 |
| Capítulos | El primero en `0:00`, 3 o más, cada uno de 10 s o más | https://support.google.com/youtube/answer/9884579 |

YouTube puede cambiar estas reglas. Si algún día el script marca algo que YouTube Studio sí acepta, gana Studio y se
corrige el script.

## Valores de partida nuestros (avisos, salvo la cobertura de la principal)

| Revisión | Valor | Por qué |
|---|---|---|
| Zona visible | 140 caracteres (`--visible`) | Lo que se alcanza a leer antes de «…más» cambia por aparato; 140 es conservador |
| Cobertura de la búsqueda principal | 2 de cada 3 palabras de contenido entre título y zona visible (error si no) | Deja usar sinónimos sin obligar a calcar la búsqueda |
| Cobertura de las demás | En cualquier parte (aviso si no) | Son secundarias: ayudan, no definen el video |
| Arranque | No abrir con un enlace ni con un saludo | La primera línea es la que vende el clic |
| Relleno | Una palabra de contenido más de 4 veces en la zona visible | Separa el énfasis natural de una lista de palabras |
| Etiquetas | De 5 a 12; ninguna igual al título completo | Cubre variantes y errores de escritura sin diluir |
| Hashtags | Más de 3 es aviso | Solo los 3 primeros se muestran sobre el título |

«Palabra de contenido» quiere decir que no cuentan las palabras vacías («de», «la», «que», «para»…) ni las de menos
de 3 letras. Singular y plural cuentan igual («semilla» y «semillas»).
