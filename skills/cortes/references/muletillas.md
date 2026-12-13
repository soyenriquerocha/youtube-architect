<!-- Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com -->
# Muletillas en español: cuándo cuentan

En español casi todas las muletillas son también palabras normales. «Este» puede ser relleno («este, la verdad no
sé») o un demostrativo («este video»). Por eso el léxico (`lexico-es.json → muletillas`) le da a cada una un
**contexto**: la regla de cuándo cuenta.

| Contexto | Cuándo cuenta | Ejemplos |
|---|---|---|
| `siempre` | En cualquier lugar | sonidos alargados: «eeeh», «mmm», «esteee» |
| `inicio` | Al empezar una oración, seguida de coma o pausa | «bueno,», «pues,», «a ver,», «entonces,» |
| `final` | Al cerrar una oración, como coletilla | «¿no?», «¿verdad?», «¿me explico?» |
| `aislada` | Suelta: es todo el segmento, va entre comas, se repite, o la sigue una pausa | «este», «tipo», «o sea», «literal» |

Excepciones fijas que el script respeta:
- «tipo» no cuenta en «un tipo de», «ese tipo», «qué tipo» ni antes de «de».
- «este» no cuenta si la palabra siguiente va pegada sin coma ni pausa («este video»).
- «bueno» no cuenta después de «muy», «tan», «más», «es», «está», «qué».

## Certeza

- `segura`: contextos `siempre` y `final`, o una muletilla `aislada` que es el segmento entero. Suma al tiempo
  ahorrado.
- `dudosa`: lo demás. Se enlista aparte para que decidas tú.

## Tus muletillas

Cada persona tiene las suyas. Si el script encuentra una que repites mucho y no está en el léxico, o marca como
muletilla algo que en tu forma de hablar no lo es, se guarda en `memoria/lexico.json`
(`muletillas_extra` o `no_son_muletilla`) con tu «sí». La próxima vez el script ya la conoce.

## Los estilos

| Estilo | Silencio desde | Respiro a cada lado | Para quién |
|---|---|---|---|
| `natural` | 1.0 s | 0.25 s | Charlas pausadas, entrevistas, temas delicados |
| `agil` (por defecto) | 0.7 s | 0.18 s | La mayoría de los videos hablados |
| `frenetico` | 0.4 s | 0.10 s | Ritmo muy rápido, estilo recorte constante |

El respiro es fijo porque un corte pegado a la palabra suena igual de brusco con pausas cortas o largas. Son valores
de partida; si tu editor siempre deja más aire, dilo y se ajusta con `--pausa` y `--aire`.
