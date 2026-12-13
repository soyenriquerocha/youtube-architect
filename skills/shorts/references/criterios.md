<!-- Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com -->
# Criterios de un tramo para Short

`tramos.mjs` mide cinco cosas en cada ventana candidata (empieza donde empieza una oración y termina donde termina
otra). Cada criterio vale de 0 a 1 y se multiplica por su peso; la suma da de 0 a 100. Bajo 50 no se entrega.
Los pesos son valores de partida nuestros, no una medición: si con el tiempo ves que otro criterio importa más en tu
canal, se ajustan.

| Criterio | Peso | Pregunta que contesta |
|---|---|---|
| `abre_sola` | 25 | ¿La primera frase se entiende sin lo de antes? |
| `gancho` | 25 | ¿La primera frase engancha? (puntaje de `gancho.mjs` ÷ 100) |
| `giro` | 20 | ¿Hay un cambio de dirección («pero», «resulta que») en la parte media? |
| `cierra` | 20 | ¿Termina en una frase corta, con punto final y una pausa después? |
| `densidad` | 10 | ¿Hay poco silencio y se habla a buen ritmo? |

## 1. Abre sola
Falla si la primera oración empieza con una palabra que apunta hacia atrás: «y», «pero», «entonces», «eso», «como
dije», «además».

- Sí: «Mi primera huerta en la azotea murió en dos semanas por regar de más.»
- No: «Entonces ahí fue cuando le cambié la tierra.» (¿Cuál tierra? ¿Ahí dónde?)

## 2. Gancho
La primera oración pasa por el mismo medidor que el gancho de un video largo. Si el tramo es bueno pero arranca
flojo, no lo descartes: para eso está la «primera frase nueva» del paso 4.

- Sí: «¿Sabes por qué tus jitomates se rajan justo antes de madurar?»
- No: «Bueno, ahora vamos a ver otra parte.»

## 3. Giro
Vale completo si el giro cae entre el 25 % y el 85 % del tramo: ahí sorprende. Al principio todavía no hay nada que
voltear; al final ya no hay tiempo de explicarlo.

- Sí: «Le puse más abono cada semana. Pero resulta que el problema era el agua, no la comida.»
- No: un tramo que solo enumera tres consejos sin ningún «pero».

## 4. Cierra
Tres condiciones: termina en signo de cierre (punto, cierre de pregunta o de exclamación), la última oración tiene 14
palabras o menos y después viene una pausa de 0.4 s o más. Con dos de tres vale la mitad.

- Sí: «Desde entonces riego cada tercer día. Y no se me ha muerto ni una.» (pausa)
- No: «…y eso lo vamos a ver con más calma en la siguiente parte del video donde también».

## 5. Densidad
Completa si los silencios ocupan 15 % o menos del tramo y se habla al menos al 90 % del ritmo medio del video. Baja
en línea recta hasta 0 cuando el silencio llega al 40 %.

- Sí: un tramo de 30 s con 3 s de pausas en total.
- No: un tramo de 30 s donde se piensa en voz alta y hay 12 s de silencio.

## Bucle
Aparte del puntaje, el script compara la última oración con la primera. Si comparten 30 % o más de sus palabras de
contenido, lo marca como «empalma»: el final puede unirse al principio para que el Short se repita sin que se note.

## Lo que el script no ve
- Si un nombre propio se presentó antes.
- Si el tramo cuenta un chiste interno del canal.
- Si en pantalla pasa algo que la transcripción no dice.

Por eso el paso 3 siempre es leer cada tramo completo.
