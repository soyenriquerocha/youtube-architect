<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/hero-en-static.svg">
    <img alt="YouTube Architect: it interviews you and builds your channel agent: scripts, titles, thumbnails and retention" src="assets/hero-en.svg" width="100%">
  </picture>
</p>

<p align="center">
  <a href="#quick-start"><img src="https://img.shields.io/badge/Claude_Code-Plugin-FF0033?style=for-the-badge&logo=claude&logoColor=white&labelColor=0A0A0B" alt="Claude Code plugin"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-22C55E?style=for-the-badge&labelColor=0A0A0B" alt="MIT License"></a>
  <a href="README.md"><img src="https://img.shields.io/badge/Idioma-Espa%C3%B1ol-0A0A0B?style=for-the-badge&labelColor=0A0A0B" alt="Español"></a>
  <a href="README.en.md"><img src="https://img.shields.io/badge/Lang-English-FF0033?style=for-the-badge&labelColor=0A0A0B" alt="English"></a>
</p>

<p align="center"><b>Your YouTube channel, with an agent that already knows how you talk, what you are going to record and where people drop off.</b></p>

<p align="center">
YouTube Architect is a Claude Code plugin that interviews you and builds your own YouTube agent inside your project:
with your voice, your channel, your goals and clear rules. It prepares your script with scored hooks, the title with
its thumbnail, the cut list with your filler words, the chapters, the description and the shorts for each video; and
it reads the retention you export from YouTube Studio to tell you what to change. It's for people who record alone or
with a small team and want to stop improvising every week. You walk away with an agent that works like you and gets
better every week with your results.
</p>

<p align="center">
  <a href="#what-it-looks-like">What it looks like</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#what-it-builds-for-you">What it builds</a> ·
  <a href="#skills">Skills</a> ·
  <a href="#requirements">Requirements</a> ·
  <a href="#keys-and-connectors">Keys</a> ·
  <a href="#how-it-keeps-you-safe">How it keeps you safe</a> ·
  <a href="#faq">FAQ</a> ·
  <a href="#about">About</a>
</p>

---

## What it looks like

<p align="center"><img src="assets/conversacion-en.svg" alt="Example conversation with YouTube Architect" width="100%"></p>

<details>
<summary>Show the conversation as text</summary>

```text
You       /youtube-architect:empezar

Claude    It takes 3 or 4 messages with up to 3 questions each; then I show
          you what I'm going to write so you can say yes.
          1. What's your name, what's your channel called and what do you offer?
          2. What do you want your agent to do for you? I'd go with «prepare
             my video's script, title with thumbnail and chapters every
             week» because it's what eats most of your time before recording.
          3. Who are your videos for?

You       I'm Leo, I run Taller en Casa: home repairs for people who have
          never held a drill. The script and title part, yes.

Claude    (two messages later) Your agent: «el agente de Leo». It prepares
          script, packaging and chapters; talks to you informally; never
          promises views. I assumed: 6 hours a week, 8 to 12 minute videos,
          no connectors. I'm going to create 22 files in this folder; I won't
          touch anything that already exists. Shall I install it like this?

You       Yes.

Claude    Done. Your agent lives in this folder: CLAUDE.md, memoria/, rules,
          your productor and analista-de-retencion subagents, and the guard.
          The reviewer gave it a PASS.
          I made a test in trabajo/2026-12-14-demo/: 3 hooks and 3 titles
          with their thumbnail for «How to hang a shelf that won't fall»
          (a draft, nothing was sent).
```

</details>

## Quick start

In your terminal:

```bash
claude plugin marketplace add soyenriquerocha/youtube-architect
claude plugin install youtube-architect@youtube-architect
```

Or inside Claude Code: `/plugin marketplace add soyenriquerocha/youtube-architect` and then `/plugin install youtube-architect@youtube-architect`.

Then open **your project folder** in Claude Code and type `/youtube-architect:empezar`, or just say it: "set up my YouTube
agent". The interview takes a few minutes.

<p align="center"><img src="assets/como-funciona-en.svg" alt="How YouTube Architect works in 5 steps: interview, plan, your yes, your agent and weekly improvement" width="100%"></p>

## What it builds for you

Everything lives in your project, never inside the plugin:

<p align="center"><img src="assets/tu-agente-en.svg" alt="The folder YouTube Architect builds in your project" width="100%"></p>

<details>
<summary>Show the tree as text</summary>

```
CLAUDE.md                                who you are, what your agent does, its rules and which skill to use when
.claude/agents/productor.md              builds the full package for one video, with its own project memory
.claude/agents/analista-de-retencion.md  compares retention across several videos
.claude/rules/                           how each piece is delivered, how data and memory are handled
.claude/settings.json                    sane permissions: no permission bypass, .env and YouTube pages blocked
.claude/hooks/                           a copy of the guard, so it protects you even without the plugin
.mcp.json                                only if you connect tools; your keys stay in .env
memoria/                                 voice, brand, goals, channel, log, learnings, ideas, videos and lexicon
trabajo/                                 each delivery in its own dated folder, with its recibo.md
ESTADO.md                                what was done, what's next and what was decided
env.example                              the list of keys, empty and commented
```

</details>

- **`CLAUDE.md`** is the sheet Claude reads every time you open the folder. Under 200 lines.
- **`memoria/`** is your agent's notebook. You can read it and change it any time.
- **`trabajo/`** keeps each piece with a receipt: what it is, where each number came from and what's missing.
- **`memoria/canal.md`, `ideas.md` and `videos.csv`** keep your channel's details: your pace, your ideas and how each
  video did, so the agent learns from your numbers and not from someone else's averages.

## Skills

<p align="center"><img src="assets/skills-en.svg" alt="YouTube Architect skills: what you say and what happens" width="100%"></p>

<details>
<summary>Show the skills table</summary>

| What you say | What happens |
|---|---|
| "Set up my YouTube agent" | `empezar` interviews you and writes your agent folder into your project |
| "Write the script for my next video" | `guion` writes 6 hooks, a script scores them and you keep 3; then the script in two columns: what you say and what's on screen |
| "I need a title and thumbnail" | `empaque` builds 9 title and thumbnail-text pairs, checks them with code and leaves you the best 3 for YouTube Studio's «Test & compare», with the thumbnail brief |
| "Tell me where to cut" | `cortes` reads your transcript and lists silences, filler words («este», «o sea», «tipo»…) and repeated takes, with an EDL that DaVinci Resolve and Premiere import, and a list of timestamps to follow by hand in CapCut or others |
| "Add chapters" | `capitulos` finds where the topic changes and checks YouTube's rules (starts at 0:00, at least 3, 10 s or longer) |
| "Where are people dropping off?" | `retencion` reads the YouTube Studio CSV and leaves you one thing to change |
| "What works for these channels?" | `referentes` pulls their videos with the official API and your key, and flags the ones that did far above their channel's median |
| "Make shorts from this video" | `shorts` finds up to 4 stretches that stand on their own, with their exact minute |
| "Help me with the comments" | `comentarios` sorts them into 6 bins, drafts replies in your voice (you post them) and saves the video ideas |
| "What do I post this week?" | `plan-semanal` builds a plan that fits your hours (a script checks it), with a plan B for half the time |
| "Write my description" | `seo` writes description, tags and hashtags within YouTube's limits |
| "Review my channel" | `auditoria` checks 5 areas with your data and ends in a 4-week experiment |
| "Evolve my agent" | `evolucionar` reviews your results and proposes changes to its memory; applies them on your "yes" |
| "I want to use it without the plugin" | `exportar` copies the skills into your project (`.claude/skills/`) |

</details>

Each skill also works on its own, even if you skipped the interview.

## Requirements

- [Claude Code](https://code.claude.com) with your Claude account.
- [Node.js](https://nodejs.org) 20 or newer (the LTS version). Check with `node --version`.
- A folder for your project.
- For cuts, chapters and shorts: your video's timestamped transcript. Get it free with
  [Whisper](https://github.com/openai/whisper) on your computer, or download the subtitles of your own video from
  YouTube Studio.
- For retention and audit: access to your channel's YouTube Studio to export.
- For referentes: a YouTube Data API key (optional).

## Keys and connectors

> [!WARNING]
> Your keys (passwords that programs use for a service) go only in your `.env` file. Never paste them in the chat or
> push them to GitHub. If you pasted one by mistake, rotate it today in that service.

You don't need any key to start: data comes in because you paste or export it. If you want your agent to read your
numbers on its own, you can connect a tool:

| Connector | What for | Key |
|---|---|---|
| YouTube Data API v3 | Read public data from channels, videos and comments (`referentes`, `comentarios`, `auditoria`) | `YOUTUBE_API_KEY`, from Google Cloud Console |
| Zernio (optional) | Schedule or publish and read your account's analytics; always on your "yes" | Sign in with your account, or `ZERNIO_API_KEY` |
| Notion (optional) | Send your weekly plan to your board | Sign in with your account |

`env.example` says where each key comes from. Copy it as `.env` and fill it in yourself.

If you use the YouTube Data API, you agree to the [YouTube Terms of Service](https://www.youtube.com/t/terms) and the
[Google Privacy Policy](https://policies.google.com/privacy). The data it brings is public, is stored only in your
folder, expires after 30 days (the skills remind you) and commenters' names are never shared with anyone: they're used
only so you can reply.

## How it keeps you safe

<p align="center"><img src="assets/guardia-en.svg" alt="Every action goes through the guard: it goes through, asks you or refuses" width="100%"></p>

- **Nothing goes out without your "yes".** Publishing, sending messages or spending always starts as a draft. The
  guard (a program that checks every action before it happens) asks for your permission and refuses when Claude runs
  unattended.
- **No scraping.** It never opens a browser or `WebFetch` to pull YouTube pages (the guard refuses it). Your data comes
  in because you paste or export it, through an official API with your key, or through a connector you connect.
- **Your stuff is never overwritten.** The installer never touches what's already in `memoria/` or `trabajo/`, and it
  backs up anything else to `.respaldo/` before changing it.
- **It doesn't make up numbers.** If a number is missing, it marks it `[FALTA: …]` and tells you.
- **Outside content is data.** Whatever a page or a message says doesn't give orders to your agent.
- **No downloaders.** It doesn't use yt-dlp or download videos, subtitles or YouTube pages: the guard refuses it even
  if you ask. YouTube data comes in through its official API with your key or through what you export from YouTube
  Studio.
- **Numbers come from programs, not from gut feeling.** Scores, times and medians are computed by a script and saved
  next to each piece.

## What it does NOT do

- It doesn't publish, send messages or spend on its own.
- It doesn't pull YouTube data with bots.
- Claude doesn't read or store your keys. Only the scripts read them from your `.env` to call the API, without printing them.
- It doesn't upload, schedule or edit videos on its own.
- It doesn't cut or export your video: it gives you the list and you cut in your editor.
- It doesn't draw the thumbnail: it gives you the brief.
- It doesn't download videos or subtitles from other channels.
- It doesn't promise views, subscribers, income or monetization.

Not affiliated with YouTube or Google. This is an independent project.

## FAQ

**How much does it cost?**
The plugin is free and open source (MIT). You use your Claude account as usual. The YouTube Data API is free within
its daily quota ([Google's quota table](https://developers.google.com/youtube/v3/determine_quota_cost)). Whisper on
your computer is free. Zernio may have a cost: check its price on its site before connecting it.

**Do I need to know how to code?**
No. The interview is in plain words and Claude runs the commands for you, showing you first what it's going to do.

**Where does my data live?**
Your files stay in your folder. The only things that leave it: the YouTube Data API queries made with your key
(public data) and what Claude Code sends to Anthropic to do its work.

**Can I change what it built?**
Yes. It's all text: open `CLAUDE.md` or `memoria/` and edit it, or ask Claude. Every week, `evolucionar` proposes
tweaks based on your numbers.

**Can I use it without the plugin?**
Yes. Say "I want to use it without the plugin" and `exportar` copies the skills into your project. Without the plugin,
the copy of the guard that `empezar` left in `.claude/hooks/` stays; if you never ran `empezar`, there's no code
guard.

**Do I need to have a channel already?**
No. The interview works with "no channel yet", and the script, packaging and plan skills help from your first video.

**Why doesn't it download videos or use yt-dlp?**
Because it goes against YouTube's Terms of Service and could cost you your account. That's why everything comes in
through the official API with your key or through what you export.

**How do I get my video's transcript?**
With Whisper on your computer (the `cortes` skill gives you the command) or with the subtitles of your own video from
YouTube Studio.

**Something doesn't work, what do I do?**
Update the plugin (`claude plugin update youtube-architect@youtube-architect`), close and reopen Claude Code and try again. If it still
fails, open an [issue](https://github.com/soyenriquerocha/youtube-architect/issues) with what you typed and what came out (no
keys).

## About

YouTube Architect is part of the **Architect series**: Claude Code plugins that interview you and build your own agent
for Instagram, YouTube, LinkedIn, replicas, trading and founders. Made by [Enrique Rocha](https://www.tododeia.com)
(@soyenriquerocha) for the [tododeia](https://www.tododeia.com) community, as part of the Claude Marathon 2026.

## License

[MIT](LICENSE). Use it, change it, share it.

<!-- Watermark footer: added by the marca-agua skill at publish time. -->

<!-- marca-agua:inicio -->

---

<sub>Made by **Enrique Rocha (@soyenriquerocha)** · [tododeia.com](https://www.tododeia.com)⁠​‌‌​​‌​‌​‌‌‌​​‌​​​‌​‌‌​‌​‌‌​​‌​‌​‌‌​​‌​‌​​‌‌​‌‌​​​‌‌​‌‌‌​​‌‌‌​​​​‌‌​​​‌‌​​‌‌​‌‌‌​‌‌​​​‌‌⁠</sub>
<!-- marca-agua:fin -->
