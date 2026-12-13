<!-- Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com -->
# Formato del guion

`escaleta.mjs` lee exactamente este formato: un título `#`, tres renglones de encabezado y secciones `##` con una
tabla de dos columnas. Respeta los nombres de sección; el texto después de «·» es libre.

```markdown
# Guion · <título de trabajo>
Promesa: <una frase>
Duración objetivo: <min> min · Ritmo: <PPM> ppm

## Gancho
| Dices | Se ve |
|---|---|
| <lo que dices> | <lo que se ve> |

## Mapa
| Dices | Se ve |
|---|---|
| <en una o dos frases, qué viene> | <tarjetas, lista en pantalla> |

## Bloque 1 · <idea>
| Dices | Se ve |
|---|---|
| … | … |
Puente: <la frase que abre el bloque siguiente>

## Bloque 2 · <idea>
| Dices | Se ve |
|---|---|
| … | … |

## Remate
| Dices | Se ve |
|---|---|
| <cumples la promesa del gancho> | … |

## Salida
| Dices | Se ve |
|---|---|
| <un solo pedido o un solo video siguiente> | <pantalla final> |
```

## Qué hace cada sección

- **Gancho.** Cumple las tres preguntas (lo que vine a ver, qué gano, por qué contigo). Ideal: de 6 a 14 segundos.
- **Mapa.** Una o dos frases que dicen qué viene. Sirve para que quien mira sepa cuánto falta. Si falta, el script avisa.
- **Bloques.** Una idea por bloque. Cada bloque, menos el último, termina con `Puente:`: una frase que deja abierta
  la pregunta del bloque siguiente («Pero eso no sirve si…», «Y ahí apareció…»). El puente evita que el video se sienta
  como una lista.
- **Remate.** Cumple lo que prometió el gancho. Si el gancho prometió un veredicto, aquí va.
- **Salida.** Un solo pedido. Mejor un video siguiente que tenga que ver con este que una lista de «suscríbete, dale
  like, comenta».

## Cifras

Cada cifra de datos (porcentaje, dinero o número de 3 o más dígitos que no sea un año) en la columna «Dices» lleva
una etiqueta en la misma fila:
- `[fuente: <de dónde>]` si viene de un estudio, una noticia o una página.
- `[dato propio]` si lo mediste tú.
- `[FALTA: <qué falta>]` si todavía no lo tienes. Nunca se inventa.

## Lo que revisa el script

| Tipo | Qué | Por qué |
|---|---|---|
| Error | Falta Gancho, Remate o Salida | Sin ellos no hay promesa, cumplimiento ni siguiente paso |
| Error | Menos de 2 Bloques | Con un solo bloque no hay desarrollo |
| Error | Un Bloque que no es el último sin `Puente:` | El salto entre ideas se siente como corte |
| Error | Cifra de datos sin etiqueta | No se publican números sin origen |
| Error | Más de un pedido en la Salida | Varios pedidos se estorban entre sí |
| Aviso | Gancho de más de 20 s | Deja margen sobre los 14 s ideales para la primera imagen |
| Aviso | Bloque de más de 90 s | Mucho tiempo en lo mismo sin puente; revísalo con tu retención |
| Aviso | Menos del 70 % de filas con «Se ve» | Algunas transiciones no necesitan plano, la mayoría sí |
| Aviso | Duración fuera de ±15 % del objetivo | El habla real varía más o menos eso frente a la estimación |
| Aviso | Falta Mapa | Quien mira no sabe qué viene |

La duración se estima con las palabras de «Dices» divididas entre tu ritmo (PPM). Si mediste tu ritmo con la skill
`cortes`, usa ese número.
