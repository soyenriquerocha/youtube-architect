<!-- Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com -->
# Los 12 tipos de gancho

El gancho son los primeros segundos del video. Tiene que contestar tres preguntas de quien acaba de dar clic: «¿esto
es lo que vine a ver?», «¿qué gano si me quedo?» y «¿por qué contigo?». `gancho.mjs` adivina el tipo de cada gancho
con patrones en español (los ids están en `lexico-es.json → tipos_gancho`); si no casa ninguno, sale `sin-tipo`.

Los ejemplos son inventados, sobre temas distintos, para que veas la forma y no copies la frase.

| id | Forma | Sirve cuando | Falla cuando | Ejemplo inventado |
|---|---|---|---|---|
| `resultado-primero` | Enseñas el final antes de explicar nada | Tienes algo visible que enseñar | No hay nada que enseñar todavía | «Este pan salió de un horno de 600 pesos. Te enseño cómo lo logré.» |
| `numero-incomodo` | Un dato con número que contradice lo que se cree | Tienes la fuente a la mano | El número no tiene fuente | «Pago 0 de comisión en mi cuenta, y el banco no quiere que lo sepas. [fuente: …]» |
| `error-propio` | Confiesas un error tuyo y lo que te costó | El error es real y tiene tamaño | El error es falso o pequeño | «Instalé mal este contacto y perdí un día de trabajo. Mira dónde me equivoqué.» |
| `pregunta-que-pica` | Una pregunta que no se puede contestar sin ver el video | La respuesta sorprende | Se contesta sola con sí o no | «¿Por qué tu cuaderno de estudio te hace olvidar más rápido?» |
| `contra-la-corriente` | Llevas la contraria a un consejo común | Tienes un motivo y una prueba | Es contrario solo por llamar la atención | «Deja de remojar los frijoles toda la noche. Te explico qué hago en su lugar.» |
| `reto-con-reloj` | Un reto con límite de tiempo, dinero o intentos | El límite cambia el resultado | El límite no importa | «Tengo 48 horas para pintar este cuarto sin ayuda.» |
| `antes-y-despues` | Dos estados y la promesa de enseñar el puente | El «después» es tuyo y se puede comprobar | El «después» no es tuyo ni comprobable | «Así estaba mi taller en enero y así está hoy. El cambio costó menos de lo que crees.» |
| `prueba-en-vivo` | «Voy a probar esto delante de ti» | El resultado es incierto de verdad | El resultado ya se sabe | «Voy a probar si esta pintura de 90 pesos aguanta la lluvia. Aquí, ahora.» |
| `lista-corta` | Pocas cosas, y avisas que la mejor va al final | Las cosas tienen peso distinto | La lista es larga o todas valen igual | «Tres herramientas que uso a diario. La tercera me ahorró una hora por semana.» |
| `historia-en-frio` | Arrancas a media escena | La escena conecta con la promesa | La escena no conecta con la promesa | «Eran las 2 de la mañana y el examen era a las 8. Ahí cambié mi forma de estudiar.» |
| `comparacion-directa` | A contra B, con veredicto prometido | El ganador no es obvio | Ya se sabe quién gana | «Tarjeta de débito contra efectivo para el súper. Al final te digo cuál uso.» |
| `advertencia` | «No hagas X hasta ver esto», con el motivo | Hay un costo real por no saberlo | No hay motivo real | «No cambies tu llave del lavabo hasta ver esto: te puede costar el piso.» |

## Cómo usar la tabla

1. Elige 4 a 6 tipos que tu tema permita de verdad. Si no tienes un dato con fuente, no uses `numero-incomodo`.
2. Escribe un gancho por tipo (dos del tipo que más te guste) y pásalos por `gancho.mjs`.
3. Muestra los 3 mejores de tipos distintos. Si dos quedan empatados, gana el que retoma el título (`eco_titulo`).

## Las seis señales del script

| Señal | Qué mira | Consejo si es la más floja |
|---|---|---|
| `concreto` | Cifras, nombres propios y unidades; resta por palabras vagas | Cambia una palabra vaga por un número, un nombre o un objeto |
| `intriga` | Expresiones que abren una pregunta; resta si la respuesta ya quedó dicha | Abre una pregunta y no la contestes en el gancho |
| `tension` | Algo en juego: perder, equivocarse, riesgo; suma si tiene tamaño | Di qué se pierde si no se queda |
| `para_ti` | Habla a quien mira: tú, te, tus, verbos en segunda persona | Pon a quien mira en la primera frase |
| `arranque` | Que no abra con saludo ni con una oración larguísima | Quita el saludo y empieza por lo que pasa |
| `ritmo` | Que dure de 6 a 14 segundos a tu ritmo de habla | Corta o junta frases hasta caer de 6 a 14 segundos |

Veredictos: `listo` desde 68, `a pulir` de 45 a 67, `rehacer` debajo de 45. Un gancho que saluda primero o que dura
demasiado no puede quedar en `listo` aunque sume (candado). Son valores de partida; `evolucionar` los ajusta con tus
resultados en `memoria/lexico.json → pesos_gancho`.
