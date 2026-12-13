<!-- Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com -->
# Las 9 formas de título

`titulo.mjs` reconoce la forma de cada título con patrones en español (`lexico-es.json → formas_titulo`). Si no casa
ninguna, sale `otra`, que no es mala: solo no tiene molde. `evolucionar` cuenta qué formas te rinden mejor a ti.

Los ejemplos son inventados.

| Forma | Cómo se ve | Sirve cuando | Cuidado |
|---|---|---|---|
| `numero-lista` | «3 errores al pintar una pared» | El video tiene partes contables | Que el número sea el real del video |
| `como` | «Cómo arreglo una silla que cojea» | Es un tutorial con resultado claro | Sin resultado concreto se vuelve genérico |
| `pregunta` | «¿Vale la pena una batidora de 900 pesos?» | La respuesta no es obvia | Si se contesta con «sí» o «no» sin ver el video, falla |
| `por-que` | «Por qué tu planta se pone amarilla» | Explicas una causa | Necesita que la causa sorprenda un poco |
| `contra` | «Deja de lavar el arroz así» | Llevas la contraria a algo común | Debe haber un motivo real en el video |
| `lo-probe` | «Probé 30 días estudiar de noche» | Hiciste la prueba de verdad | Se nota si no la hiciste |
| `versus` | «Bicicleta o camión para ir al trabajo» | Hay dos opciones con veredicto | Si ya se sabe quién gana, no hay clic |
| `historia` | «El día que perdí mi primer cliente» | Hay un momento que cambió algo | La historia debe conectar con quien mira |
| `extremo` | «El peor consejo que me dieron para ahorrar» | Tienes con qué comparar | Superlativos vacíos suenan a humo |

## Revisiones del script

| Revisión | Puntos | Qué pide |
|---|---|---|
| `promesa_al_frente` | 20 | Algo de contenido o una cifra en las 4 primeras palabras, y la promesa completa dentro de lo visible |
| `concreto` | 20 | Una cifra, un nombre, un año o una cantidad |
| `sin_humo` | 15 | Nada de frases infladas («no vas a creer…») y como mucho una palabra vaga |
| `largo` | 15 | De 15 a 55 caracteres (de 56 a 70 da la mitad) |
| `mayusculas` | 10 | Como mucho una palabra toda en mayúsculas; las siglas como IA o SEO no cuentan |
| `gancho` | 10 | Algo de tensión o de intriga |
| `limpio` | 10 | Signos en pareja («¿…?», «¡…!»), sin punto final, sin dobles signos |

Regla de YouTube: el título no puede pasar de 100 caracteres (lo marca YouTube Studio al escribirlo; ayuda oficial en
https://support.google.com/youtube). Lo demás son valores de partida nuestros: lo visible depende del
aparato, por eso `--visible` es una opción (50 por defecto).

Veredictos: `listo` desde 75, `a pulir` de 50 a 74, `rehacer` debajo de 50.
