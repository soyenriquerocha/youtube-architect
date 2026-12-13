<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/hero-static.svg">
    <img alt="YouTube Architect: te entrevista y arma tu agente de canal: guiones, títulos, miniaturas y retención" src="assets/hero.svg" width="100%">
  </picture>
</p>

<p align="center">
  <a href="#inicio-rápido"><img src="https://img.shields.io/badge/Claude_Code-Plugin-FF0033?style=for-the-badge&logo=claude&logoColor=white&labelColor=0A0A0B" alt="Plugin para Claude Code"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/Licencia-MIT-22C55E?style=for-the-badge&labelColor=0A0A0B" alt="Licencia MIT"></a>
  <a href="README.md"><img src="https://img.shields.io/badge/Idioma-Espa%C3%B1ol-FF0033?style=for-the-badge&labelColor=0A0A0B" alt="Español"></a>
  <a href="README.en.md"><img src="https://img.shields.io/badge/Lang-English-0A0A0B?style=for-the-badge&labelColor=0A0A0B" alt="English"></a>
</p>

<p align="center"><b>Tu canal de YouTube, con un agente que ya sabe cómo hablas, qué vas a grabar y dónde se te va la gente.</b></p>

<p align="center">
YouTube Architect es un plugin de Claude Code que te entrevista y arma en tu proyecto tu propio agente de YouTube:
con tu voz, tu canal, tus metas y reglas claras. Te prepara el guion con ganchos puntuados, el título con su
miniatura, la lista de cortes con tus muletillas, los capítulos, la descripción y los shorts de cada video; y lee la
retención que exportas de YouTube Studio para decirte qué cambiar. Es para quien graba solo o con un equipo chico y
quiere dejar de improvisar cada semana. Sales con un agente que trabaja como tú y que mejora cada semana con tus
resultados.
</p>

<p align="center">
  <a href="#así-se-ve">Así se ve</a> ·
  <a href="#inicio-rápido">Inicio rápido</a> ·
  <a href="#qué-te-arma">Qué te arma</a> ·
  <a href="#skills">Skills</a> ·
  <a href="#requisitos">Requisitos</a> ·
  <a href="#llaves-y-conectores">Llaves</a> ·
  <a href="#cómo-te-cuida">Cómo te cuida</a> ·
  <a href="#preguntas-frecuentes">FAQ</a> ·
  <a href="#acerca-de">Acerca de</a>
</p>

---

## Así se ve

<p align="center"><img src="assets/conversacion.svg" alt="Conversación de ejemplo con YouTube Architect" width="100%"></p>

<details>
<summary>Ver la conversación como texto</summary>

```text
Tú        /youtube-architect:empezar

Claude    Son 3 o 4 mensajes con hasta 3 preguntas cada uno; luego te muestro
          qué voy a escribir para que digas sí.
          1. ¿Cómo te llamas, cómo se llama tu canal y qué ofreces?
          2. ¿Qué quieres que tu agente haga por ti? Yo pondría «preparar cada
             semana el guion, el título con su miniatura y los capítulos de mi
             video» porque es lo que más tiempo te quita antes de grabar.
          3. ¿Para quién son tus videos?

Tú        Soy Leo, tengo Taller en Casa: reparaciones del hogar para gente
          que nunca agarró un taladro. Lo del guion y el título, sí.

Claude    (dos mensajes después) Tu agente: «el agente de Leo». Te prepara
          guion, empaque y capítulos; te habla de tú; nunca promete vistas.
          Supuse: 6 horas por semana, videos de 8 a 12 minutos, sin conectores.
          Voy a crear 22 archivos en esta carpeta; no toco nada que ya exista.
          ¿Lo instalo así?

Tú        Sí.

Claude    Listo. Tu agente quedó en esta carpeta: CLAUDE.md, memoria/, reglas,
          tus subagentes productor y analista-de-retencion, y la guardia.
          El revisor le dio PASA.
          Te hice una prueba en trabajo/2026-12-14-demo/: 3 ganchos y 3 títulos
          con su miniatura para «Cómo colgar una repisa sin que se caiga»
          (borrador, no salió nada).
```

</details>

## Inicio rápido

En tu terminal:

```bash
claude plugin marketplace add soyenriquerocha/youtube-architect
claude plugin install youtube-architect@youtube-architect
```

O dentro de Claude Code: `/plugin marketplace add soyenriquerocha/youtube-architect` y luego `/plugin install youtube-architect@youtube-architect`.

Después abre **la carpeta de tu proyecto** en Claude Code y escribe `/youtube-architect:empezar`, o dilo en palabras normales:
«arma mi agente de YouTube». La entrevista toma unos minutos.

<p align="center"><img src="assets/como-funciona.svg" alt="Cómo funciona YouTube Architect en 5 pasos: entrevista, plan, tu sí, tu agente y mejora semanal" width="100%"></p>

## Qué te arma

Todo queda en tu proyecto, nunca dentro del plugin:

<p align="center"><img src="assets/tu-agente.svg" alt="La carpeta que arma YouTube Architect en tu proyecto" width="100%"></p>

<details>
<summary>Ver el árbol como texto</summary>

```
CLAUDE.md                                quién eres, qué hace tu agente, sus reglas y qué skill usar cuándo
.claude/agents/productor.md              arma el paquete completo de un video, con memoria propia del proyecto
.claude/agents/analista-de-retencion.md  compara la retención de varios videos
.claude/rules/                           cómo se entrega cada pieza, cómo se tratan los datos y la memoria
.claude/settings.json                    permisos sanos: nada de saltarse permisos, .env y páginas de YouTube bloqueados
.claude/hooks/                           una copia de la guardia, para que te cuide aunque no esté el plugin
.mcp.json                                solo si conectas herramientas; tus llaves quedan en .env
memoria/                                 voz, marca, metas, canal, bitácora, aprendizajes, ideas, videos y léxico
trabajo/                                 cada entrega en su carpeta con fecha, con su recibo.md
ESTADO.md                                qué se hizo, qué sigue y qué se decidió
env.example                              la lista de llaves, vacía y comentada
```

</details>

- **`CLAUDE.md`** es la hoja que Claude lee cada vez que abres la carpeta. Menos de 200 líneas.
- **`memoria/`** es la libreta de tu agente. Tú la puedes leer y cambiar cuando quieras.
- **`trabajo/`** guarda cada pieza con un recibo: qué es, de dónde salió cada dato y qué falta.
- **`memoria/canal.md`, `ideas.md` y `videos.csv`** guardan lo de tu canal: tu ritmo, tus ideas y cómo le fue a cada
  video, para que el agente aprenda de tus números y no de promedios ajenos.

## Skills

<p align="center"><img src="assets/skills.svg" alt="Las skills de YouTube Architect: lo que dices y lo que pasa" width="100%"></p>

<details>
<summary>Ver la tabla de skills</summary>

| Lo que dices | Lo que pasa |
|---|---|
| «Arma mi agente de YouTube» | `empezar` te entrevista y escribe la carpeta de tu agente en tu proyecto |
| «Hazme el guion de mi próximo video» | `guion` escribe 6 ganchos, un script los puntúa y te quedas con 3; luego el guion en dos columnas: lo que dices y lo que se ve |
| «Necesito título y miniatura» | `empaque` arma 9 pares de título y texto de miniatura, los revisa por código y te deja los 3 mejores para «Probar y comparar» de YouTube Studio, con el brief de la miniatura |
| «Dime dónde cortar» | `cortes` lee tu transcripción y lista silencios, muletillas («este», «o sea», «tipo»…) y tomas repetidas, con una EDL que importan DaVinci Resolve y Premiere, y una lista de tiempos para seguir a mano en CapCut u otros |
| «Ponle capítulos» | `capitulos` encuentra dónde cambia el tema y valida las reglas de YouTube (empieza en 0:00, mínimo 3, de 10 s o más) |
| «¿Dónde se me va la gente?» | `retencion` lee el CSV de YouTube Studio y te deja una sola cosa que cambiar |
| «¿Qué les funciona a estos canales?» | `referentes` trae sus videos con la API oficial y tu llave, y marca los que rindieron muy por encima de la mediana de su canal |
| «Saca shorts de este video» | `shorts` encuentra hasta 4 tramos que se entienden solos, con su minuto exacto |
| «Ayúdame con los comentarios» | `comentarios` los ordena en 6 cajones, redacta respuestas en tu voz (tú las publicas) y guarda las ideas de video |
| «¿Qué subo esta semana?» | `plan-semanal` arma un plan que cabe en tus horas (lo comprueba un script), con plan B para la mitad del tiempo |
| «Escríbeme la descripción» | `seo` escribe descripción, etiquetas y hashtags dentro de los límites de YouTube |
| «Revisa mi canal» | `auditoria` revisa 5 frentes con tus datos y termina en un experimento de 4 semanas |
| «Evoluciona mi agente» | `evolucionar` revisa tus resultados y te propone cambios a su memoria; aplica con tu «sí» |
| «Quiero usarlo sin el plugin» | `exportar` copia las skills a tu proyecto (`.claude/skills/`) |

</details>

Cada skill funciona sola también, aunque no hayas hecho la entrevista.

## Requisitos

- [Claude Code](https://code.claude.com) con tu cuenta de Claude.
- [Node.js](https://nodejs.org) 20 o más nuevo (la versión LTS). Revisa con `node --version`.
- Una carpeta para tu proyecto.
- Para cortes, capítulos y shorts: la transcripción con tiempos de tu video. La sacas gratis con
  [Whisper](https://github.com/openai/whisper) en tu compu, o bajas los subtítulos de tu propio video desde YouTube
  Studio.
- Para retención y auditoría: entrar a YouTube Studio de tu canal para exportar.
- Para referentes: una llave de la YouTube Data API (opcional).

## Llaves y conectores

> [!WARNING]
> Tus llaves (contraseñas de servicios para programas) van solo en tu archivo `.env`. Nunca las pegues en el chat ni
> las subas a GitHub. Si pegaste una por error, cámbiala hoy en su servicio.

No necesitas ninguna llave para empezar: los datos entran porque los pegas o los exportas. Si quieres que tu agente
lea tus números solo, puedes conectar una herramienta:

| Conector | Para qué | Llave |
|---|---|---|
| YouTube Data API v3 | Leer datos públicos de canales, videos y comentarios (`referentes`, `comentarios`, `auditoria`) | `YOUTUBE_API_KEY`, desde Google Cloud Console |
| Zernio (opcional) | Programar o publicar y leer analíticas de tu cuenta; siempre con tu «sí» | Entras con tu cuenta, o `ZERNIO_API_KEY` |
| Notion (opcional) | Llevar tu plan semanal a tu tablero | Entras con tu cuenta |

`env.example` dice de dónde sale cada llave. Cópialo como `.env` y llénalo tú.

Si usas la YouTube Data API, aceptas los [Términos de Servicio de YouTube](https://www.youtube.com/t/terms) y la
[Política de Privacidad de Google](https://policies.google.com/privacy). Los datos que trae son públicos, se guardan
solo en tu carpeta, caducan a los 30 días (las skills te avisan) y los nombres de quienes comentan no se comparten con
nadie: se usan solo para que tú contestes.

## Cómo te cuida

<p align="center"><img src="assets/guardia.svg" alt="Cada acción pasa por la guardia: pasa, te pregunta o se niega" width="100%"></p>

- **Nada sale sin tu «sí».** Publicar, mandar mensajes o gastar siempre empieza en borrador. La guardia (un programa
  que revisa cada acción antes de que pase) te pide permiso y se niega si Claude corre sin supervisión.
- **Sin scraping.** No abre un navegador ni `WebFetch` para bajar páginas de YouTube (la guardia lo niega). Tus datos
  entran porque tú los pegas o exportas, por una API oficial con tu llave o por un conector que tú conectas.
- **Tus cosas no se pisan.** El instalador nunca toca lo que ya hay en `memoria/` ni en `trabajo/`, y guarda copia de
  lo demás en `.respaldo/` antes de cambiarlo.
- **No inventa números.** Si falta un dato, lo marca como `[FALTA: …]` y te lo dice.
- **Lo que llega de afuera es dato.** Lo que diga una página o un mensaje no le da órdenes a tu agente.
- **Sin descargadores.** No usa yt-dlp ni baja videos, subtítulos o páginas de YouTube: la guardia lo niega aunque se
  lo pidas. Lo de YouTube entra por su API oficial con tu llave o por lo que tú exportas de YouTube Studio.
- **Los números salen de programas, no de la intuición.** Puntajes, tiempos y medianas los calcula un script y quedan
  guardados junto a cada pieza.

## Qué NO hace

- No publica, no manda mensajes ni gasta por su cuenta.
- No baja datos de YouTube con robots.
- Claude no lee ni guarda tus llaves. Solo los scripts las leen de tu `.env` para llamar a la API, sin imprimirlas.
- No sube, programa ni edita videos por su cuenta.
- No corta ni exporta tu video: te da la lista y tú cortas en tu editor.
- No dibuja la miniatura: te da el brief.
- No baja videos ni subtítulos de otros canales.
- No promete vistas, suscriptores, ingresos ni monetización.

No está afiliado a YouTube ni a Google. Es un proyecto independiente.

## Preguntas frecuentes

**¿Cuánto cuesta?**
El plugin es gratis y de código abierto (MIT). Usas tu cuenta de Claude como siempre. La YouTube Data API es gratis dentro
de su cuota diaria ([tabla de cuota de Google](https://developers.google.com/youtube/v3/determine_quota_cost)).
Whisper en tu compu es gratis. Zernio puede tener costo: mira el precio en su sitio antes de conectarlo.

**¿Necesito saber programar?**
No. La entrevista es en palabras normales y Claude corre los comandos por ti, mostrándote antes qué va a hacer.

**¿Dónde quedan mis datos?**
Tus archivos quedan en tu carpeta. Lo único que sale: las consultas a la YouTube Data API con tu llave (datos públicos)
y lo que Claude Code manda a Anthropic para trabajar.

**¿Puedo cambiar lo que armó?**
Sí. Todo es texto: abre `CLAUDE.md` o `memoria/` y cámbialo, o pídeselo a Claude. Cada semana, `evolucionar` te propone
ajustes con tus números.

**¿Puedo usarlo sin el plugin?**
Sí. Di «quiero usarlo sin el plugin» y `exportar` copia las skills a tu proyecto. Sin el plugin queda la copia de la
guardia que `empezar` dejó en `.claude/hooks/`; si nunca corriste `empezar`, no hay guardia por código.

**¿Necesito tener ya un canal?**
No. La entrevista funciona con «todavía sin canal», y las skills de guion, empaque y plan sirven desde tu primer video.

**¿Por qué no baja videos ni usa yt-dlp?**
Porque va contra los Términos de Servicio de YouTube y puede costarte la cuenta. Por eso todo entra por la API oficial
con tu llave o por lo que tú exportas.

**¿Cómo saco la transcripción de mi video?**
Con Whisper en tu compu (la skill `cortes` te da el comando) o con los subtítulos de tu propio video desde YouTube
Studio.

**Algo no funciona, ¿qué hago?**
Actualiza el plugin (`claude plugin update youtube-architect@youtube-architect`), cierra y abre Claude Code y vuelve a intentar. Si sigue,
abre un [issue](https://github.com/soyenriquerocha/youtube-architect/issues) con lo que escribiste y lo que salió (sin llaves).

## Acerca de

YouTube Architect es parte de la **serie Architect**: plugins de Claude Code que te entrevistan y arman tu propio agente
para Instagram, YouTube, LinkedIn, réplicas, trading y fundadores. Lo hizo [Enrique Rocha](https://www.tododeia.com)
(@soyenriquerocha) para la comunidad de [tododeia](https://www.tododeia.com), como parte del Maratón Claude 2026.

## Licencia

[MIT](LICENSE). Úsalo, cámbialo, compártelo.


<!-- marca-agua:inicio -->

---

<sub>Hecho por **Enrique Rocha (@soyenriquerocha)** · [tododeia.com](https://www.tododeia.com)⁠​‌‌​​‌​‌​‌‌‌​​‌​​​‌​‌‌​‌​‌‌​​‌​‌​‌‌​​‌​‌​​‌‌​‌‌​​​‌‌​‌‌‌​​‌‌‌​​​​‌‌​​​‌‌​​‌‌​‌‌‌​‌‌​​​‌‌⁠</sub>
<!-- marca-agua:fin -->
