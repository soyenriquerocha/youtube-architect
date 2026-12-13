<!-- Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com -->
# Cuántas horas cuesta cada pieza

`semana.mjs` trae costos de partida. No son una medición: son una suma razonada por etapas para alguien que graba
hablando a cámara y edita por su cuenta. Lo correcto es reemplazarlos por los tuyos en cuanto los sepas.

| Tipo | Horas | De dónde sale |
|---|---|---|
| `largo` | 9 | Guion 2 + grabación 2 + edición 4 + título, miniatura y descripción 1 |
| `short-derivado` | 0.75 | Elegir el tramo, recortar, subtítulos y título: el material ya existe |
| `short-nuevo` | 1.5 | Idea, grabación corta y edición: hay que grabar algo nuevo |
| `comunidad` | 0.5 | Una publicación o encuesta en la pestaña Publicaciones (antes Comunidad), con su imagen |
| `terminar` | (a mano) | Algo a medio hacer: solo tú sabes cuánto le falta. Es obligatorio poner `horas` |

## Las otras reglas del script
- **Margen de 0.85:** el plan solo puede usar el 85 % de tus horas. Casi toda semana trae un imprevisto, y un plan al
  100 % se rompe el primer día. Se cambia con `--margen`.
- **Tope de 4 horas por día:** más que eso, además de un trabajo, no se sostiene. Pasarse es aviso, no error. Se
  cambia con `--tope-dia`.
- **Un solo largo** salvo que las horas con margen alcancen para dos.
- **Plan B a la mitad de tus horas:** es el tamaño de una semana mala. Se arma por prioridad y respeta que un derivado
  no entre sin su largo.

## Un largo se reparte en varios días
Nadie hace un video largo de un tirón. En `plan.json`, en vez de `"dia"`, usa `"dias"` con las etapas de la semana:
```json
{ "pieza": "Video: mi huerta en la azotea", "tipo": "largo", "dias": ["lunes", "miercoles", "jueves"], "prioridad": 1 }
```
Las horas se reparten parejo entre esos días (9 h en tres días = 3 h por día, bajo el tope de 4) y, para los shorts
que salen de él, cuenta el último día: un derivado no puede ir antes de que el largo esté terminado.

## Si tienes de 6 a 10 horas: un largo cada dos semanas
Con el costo de partida (9 h) y el margen de 0.85, un largo por semana pide 11 horas o más (9 ÷ 0.85 ≈ 10.6). Con
menos, parte el largo en dos semanas con piezas `terminar`:

| Semana | Pieza | Horas |
|---|---|---|
| A | `{ "pieza": "Largo: guion y grabación", "tipo": "terminar", "horas": 4, "dias": ["martes", "jueves"] }` | 4 |
| B | `{ "pieza": "Largo: edición y empaque", "tipo": "terminar", "horas": 5, "dias": ["lunes", "miercoles"] }` | 5 |

Con 6 horas tienes 5.1 con margen. La semana B (5 h) queda casi llena y no le cabe nada más. La semana A (4 h) deja
1.1 h libres: alcanza para una publicación de comunidad (0.5 h) o para un short sacado del largo que publicaste la
semana anterior (0.75 h). Ese largo no aparece en el plan de esta semana, así que el short va como `short-nuevo` con
`"horas": 0.75`, sin `depende_de`.

Con 4 o 5 horas (3.4 a 4.25 con margen) la semana B ya no cabe: reparte el largo en tres semanas de 3 h cada una
(guion, grabación, edición y empaque), o baja tus costos cuando los midas. Con menos de 4 horas tampoco caben 3 h
(con 3 horas quedan 2.55 con margen): parte el largo en más semanas, con piezas más chicas, o baja tus costos.

## Cómo poner tus costos
Opción 1, en cada pieza de `plan.json`: `"horas": 6`.

Opción 2, un archivo para toda la semana (por ejemplo `memoria/costos.json`) y pasarlo con `--costos`:
```json
{ "largo": 7, "short-derivado": 0.5, "short-nuevo": 2, "comunidad": 0.25 }
```

Para saber tus horas reales, anota en el recibo de cada pieza cuánto te tomó. Después de 3 o 4 piezas, la skill
`evolucionar` puede proponer los costos nuevos para `memoria/canal.md`.
