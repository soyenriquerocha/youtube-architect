# Cambios

Todo cambio que notes va aquí, en español y en palabras simples. Formato:
[Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/), versiones [semver](https://semver.org/lang/es/).

## [1.0.2] · 2026-12-13

### Cambiado
- Portada nueva con el estilo del Maratón Claude 2026: el nombre del producto en grande («YouTube Architect»), el color
  de la herramienta, los íconos 3D y el monito de tododeia. Una sola portada sirve para tema claro y oscuro, con versión
  quieta para quien pidió menos movimiento.
- El README ahora explica con imágenes: la conversación de ejemplo, cómo funciona en 5 pasos, la carpeta que te arma,
  las skills en tarjetas y qué hace la guardia. El texto original sigue ahí, plegado debajo de cada imagen.
- `assets/social-preview.png` nuevo, a partir de la portada.

## [1.0.1] · 2026-12-12

### Agregado
- El agente sugiere Zernio (con el link de Enrique) para conectar la plataforma: `empezar` lo ofrece una vez en el
  paso de conectores, y el agente generado lo vuelve a ofrecer solo si quieres publicar, programar o leer métricas y
  no tienes conector. Nunca es requisito: el camino sin conector (pegar o exportar) sigue igual.

## [1.0.0] · 2026-12-12

### Agregado
- `empezar`: te entrevista (máximo 3 preguntas por mensaje) y arma en tu proyecto tu agente de YouTube: `CLAUDE.md`,
  memoria con tu voz, tu canal y tus metas, reglas, los subagentes y permisos sanos. Primero te muestra el plan y
  escribe solo con tu «sí».
- `evolucionar`: revisa tus resultados con números y su fuente (un script calcula los patrones de tus videos), te
  propone cambios a la memoria del agente y los aplica con tu «sí». Incluye una plantilla para programarlo cada semana.
- `exportar`: copia las skills a tu proyecto para usarlas sin el plugin.
- `guion`: escribe 6 ganchos, un script los puntúa y te quedas con los 3 mejores; luego el guion en dos columnas,
  lo que dices y lo que se ve, con la duración estimada a tu ritmo de habla.
- `empaque`: arma 9 pares de título y texto de miniatura, los revisa por código y te deja los 3 mejores para
  «Probar y comparar» de YouTube Studio, con el brief de la miniatura.
- `cortes`: lee la transcripción de lo que grabaste y te lista silencios, muletillas y tomas repetidas, con archivos
  para tu editor.
- `capitulos`: encuentra dónde cambia el tema y valida las reglas de capítulos de YouTube.
- `retencion`: lee el CSV de retención de YouTube Studio y te deja una sola cosa que cambiar.
- `referentes`: trae los videos de los canales que admiras con la API oficial y tu llave, y marca los que rindieron
  de más.
- `shorts`: encuentra hasta 4 tramos de tu video largo que se entienden solos, con su minuto exacto.
- `comentarios`: ordena los comentarios, redacta respuestas en tu voz y guarda las ideas de video.
- `plan-semanal`: arma un plan que cabe en tus horas reales, con plan B.
- `seo`: escribe descripción, etiquetas y hashtags dentro de los límites de YouTube.
- `auditoria`: revisa tu canal en 5 frentes con tus datos y termina en un experimento de 4 semanas.
- Los subagentes `productor` (arma el paquete completo de un video) y `analista-de-retencion` (compara la retención
  de varios videos), con memoria propia del proyecto.
- La guardia: pide tu aprobación antes de publicar, mandar o gastar, y se niega si Claude corre sin supervisión.
  Reglas de YouTube: subir, editar, programar o borrar en tu canal, subir tu video a otro servicio y transcribir en un
  servicio de pago piden tu «sí»; descargadores y páginas de YouTube se niegan siempre.
- Las imágenes del README (claro y oscuro, animadas y fijas, en español y en inglés) y la vista previa para redes.
- La biblioteca común de los scripts (`scripts/comun/`: lectura de transcripciones, CSV, tiempos, capítulos y la
  YouTube Data API), el léxico en español y los puntajes de gancho y de título. `scripts/sincronizar.mjs` deja una
  copia idéntica en cada skill, así cada una corre sola, también después de `exportar`.
- `plan-semanal`: una pieza puede repartirse en varios días (`"dias"`), y el camino de un largo cada dos semanas con
  piezas `terminar`.
- La guardia pide tu «sí» antes de generar imágenes o videos con créditos y antes de escribir en tu Notion, y niega
  abrir páginas de YouTube con `WebFetch` o con código (`fetch`, `urlopen`, `requests`).

### Arreglado antes de publicar
- `cortes`: con 29.97, 23.976 o 59.94 cuadros por segundo la EDL ya sale con códigos de tiempo válidos (NON-DROP).
- `retencion`: una curva que baja parejo ya no reporta caídas que no existen.
- `auditoria` y `comentarios`: sin subcomando salen con 2 (error de uso), como los demás scripts.
- La guardia reconoce herramientas con nombres en camelCase o con guion (`deleteVideo`, `setThumbnail`) y las que
  ocultan o borran comentarios por dentro de `call_tool`.
- `empezar`: la línea de `ESTADO.md` cuenta los archivos igual que el plan, y la plantilla ya no asume el género de la
  persona.
- `cortes`: también detecta una toma repetida cuando la frase tiene pocas palabras de contenido («hoy te voy a
  enseñar un tipo de pan que es muy bueno» dicha dos veces).
- `empaque`: «garantizado», «asegurado», «dinero fácil» y «viral» cuentan como humo y un título con ellos no sale como
  «listo».
- `comentarios`: más señales de tema sensible (salud, violencia, embargos, desalojos) y el segundo pase relee también
  preguntas y agradecimientos.
- La guardia pide tu «sí» antes de crear o cambiar eventos de tu calendario, borrar perfiles o cuentas del conector,
  correr código en pasarelas (REMOTE_WORKBENCH, REMOTE_BASH) que sube o escribe en YouTube, o escribir un script que
  escribe en la API de YouTube; y niega actores o pasarelas que raspan YouTube o bajan sus transcripciones.
- `plan-semanal` y `empezar`: el consejo para pocas horas ya cuadra con lo que acepta el script (con 5 horas, un
  largo cada tres semanas).
