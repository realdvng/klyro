---
name: Klyro — Iridescent Cloud Edge
description: Airy cloud-white polling, word cloud, and live quiz platform edged in pastel spectral diffraction light.
world: clouds-storms-auroras-iridescent-cloud-edge
colors:
  cloud-white: "#ffffff"
  mist-surface: "#f8fafc"
  horizon-mist: "#f5f6f7"
  obsidian-ink: "#0f172a"
  charcoal-ink: "#1e2232"
  slate-muted: "#334155"
  slate-subtle: "#475569"
  hairline-border: "#e2e8f0"
  hairline-strong: "#cbd5e1"
  diffraction-mint: "#cdeee6"
  diffraction-rose: "#f9d5e5"
  diffraction-violet: "#d9d1ff"
  emerald-success: "#047857"
  rose-alert: "#be123c"
typography:
  display:
    fontFamily: "Sarabun, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "clamp(2.4rem, 4.46vw, 3.75rem)"
    fontWeight: 300
    lineHeight: 1.12
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Sarabun, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "clamp(1.85rem, 3.2vw, 2.6rem)"
    fontWeight: 300
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Sarabun, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "clamp(1.3rem, 1.93vw, 1.625rem)"
    fontWeight: 400
    lineHeight: 1.24
  body:
    fontFamily: "Sarabun, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.55
  ui:
    fontFamily: "IBM Plex Sans, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "0.94rem"
    fontWeight: 500
    lineHeight: 1.5
    letterSpacing: "-0.011em"
  code:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "1rem"
    fontWeight: 500
    letterSpacing: "0.08em"
rounded:
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "22px"
  pill: "999px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "24px"
  xl: "36px"
components:
  button-primary:
    backgroundColor: "{colors.obsidian-ink}"
    textColor: "{colors.cloud-white}"
    rounded: "{rounded.pill}"
    padding: "10px 22px"
  button-spectral:
    backgroundColor: "{colors.cloud-white}"
    textColor: "{colors.obsidian-ink}"
    rounded: "{rounded.pill}"
    padding: "0 24px"
  stage-card:
    backgroundColor: "{colors.cloud-white}"
    textColor: "{colors.charcoal-ink}"
    rounded: "{rounded.lg}"
    padding: "28px 24px"
  badge-live:
    backgroundColor: "{colors.cloud-white}"
    textColor: "{colors.slate-muted}"
    rounded: "{rounded.pill}"
    padding: "3px 11px"
---

# Design System: Klyro

## Overview
**Creative North Star: "Iridescent Cloud Edge"**
Klyro trades heavy dark chrome and hard borders for a sunlit cirrus atmosphere: expansive cloud-white canvas space bounded by crisp 1px hairlines, pill-shaped interactive controls, and subtle mint-to-rose-to-violet spectral fringes that echo atmospheric light diffraction. Audience-facing surfaces stay airy and friction-free so votes, room codes, and live standings read effortlessly at a glance from a phone or the back of an auditorium.

When presenting on the live stage (`100vw x 100vh`), the workspace shifts cleanly into high-contrast Midnight Slate (`#0f172a`) or selectable slide themes (`Paper Mist`, `Sky`, `Coral`, `Mint`, `Sunlit Amber`) while keeping pill bars, diffused elevation, and clean Sarabun typography consistent across every screen.

**Key Characteristics:**
- Sunlit `#ffffff` and `#f8fafc` mist surfaces paired with `#1e2232` and `#334155` slate ink (>= 4.5:1 AA contrast everywhere).
- Signature atmospheric horizon plate (`cloud-horizon.png`) anchored below the top navigation bar on the landing viewport.
- Pastel spectral diffraction borders (`#9adfd0` -> `#f2b7d1` -> `#bab0ff`) reserved strictly for key focus surfaces and spectral pill CTAs.
- Zero thick offset shadows, zero eyebrow kickers above headings, and self-hosted `Sarabun` + `JetBrains Mono` typography complying with strict CSP.

## Colors
Pure cloud white and cool mist establish calm legibility, punctuated only by pastel spectral fringes and deep obsidian CTAs.

### Primary & Spectral Accents
- **Obsidian Ink** (`#0f172a`): Primary interactive fills (`Join`, `Enter Room`, `Log In`), focused active pills, and dark presentation canvas base.
- **Diffraction Mint / Rose / Violet** (`#cdeee6`, `#f9d5e5`, `#d9d1ff`): Live poll fill tracks, leader row highlights, spectral pill borders, and deck card thumbnails.
- **Emerald Success / Rose Alert** (`#047857`, `#be123c`): Correct quiz feedback banners, live connection indicators, and form validation errors.

### Neutrals
- **Cloud White** (`#ffffff`): Primary page canvas and modal/card interiors.
- **Mist Surface** (`#f8fafc` / `#f5f6f7`): Secondary inspector panels, code chips, and alternating section bands.
- **Charcoal & Slate Ink** (`#1e2232`, `#334155`, `#475569`): Body text, headlines, subtitles, and input placeholders (`#475569` guarantees >= 4.5:1 against white).
- **Hairline Borders** (`#e2e8f0`, `#cbd5e1`): 1px structural dividers across navbars, panes, and cards.

## Typography
**Display / UI / Body / Code Fonts:** Self-hosted `Sarabun` (weights `300`–`700`) provides light humanist openness on the landing showcase, while `IBM Plex Sans` (`400`–`700`) brings crisp, neutral enterprise software clarity to Presenter Studio, authentication forms, and participant controls; `JetBrains Mono` renders session codes, point tallies, and timers cleanly.

### Hierarchy
- **Display** (`Sarabun` `300`, `clamp(2.4rem, 4.46vw, 3.75rem)`, `line-height: 1.12`, `-0.025em`): Landing hero headline with `text-wrap: balance`.
- **Headline** (`Sarabun` `300`, `clamp(1.85rem, 3.2vw, 2.6rem)`, `line-height: 1.15`): Below-the-fold workflow and format section headings.
- **Title** (`Sarabun` `400`, `clamp(1.3rem, 1.93vw, 1.625rem)`, `line-height: 1.24`): Stage question prompt inside landing showcase and presenter editor.
- **Body** (`Sarabun` `400`, `1rem`, `line-height: 1.55`): Supporting copy and option labels with `text-wrap: pretty`.
- **Code** (`JetBrains Mono` `500`, `1rem`, `letter-spacing: 0.08em`): 6-character join codes and numeric score counters (`tabular-nums`).

## Layout
- Fluid responsive layout anchored by centered reading containers (`1120px` narrative bands, `1220px` presenter workspace, `680px` participant mobile column) and a 3-pane Presenter Studio (`236px` slide filmstrip, `minmax(0, 1fr)` editable canvas, `340px` inspector).
- Below `1080px`, studio panes stack cleanly into a horizontal scrollable filmstrip above the stage; below `900px`, two-column hero stage, format grids, and auth split collapse to single columns; below `640px`, mobile navbar tightens to `70px` with hidden overflow links.

## Elevation & Depth
Elevation uses diffused cool slate shadows rather than hard opaque strokes.
- **Shadow Vocabulary:**
  - `--shadow-xs`: `0 1px 2px rgba(15, 23, 42, 0.04)` (nav pills, subtle cards)
  - `--shadow-sm`: `0 8px 24px -10px rgba(30, 34, 50, 0.08), 0 1px 3px rgba(30, 34, 50, 0.03)` (hero join pill, cards)
  - `--shadow-md`: `0 18px 42px -14px rgba(30, 34, 50, 0.11), 0 4px 14px -4px rgba(30, 34, 50, 0.05)` (hero showcase stage, canvas)
  - `--shadow-lg`: `0 28px 60px -18px rgba(30, 34, 50, 0.16), 0 8px 22px -6px rgba(30, 34, 50, 0.06)` (floating dock, popovers)

**The Hairline Horizon Rule.** Separate inner regions using `1px solid #e2e8f0` dividers and whitespace instead of nesting bordered cards inside bordered cards.

## Shapes
- Rounded pill controls (`999px`) unify all buttons, poll bars, status badges, and inline join bars.
- Stage panels (`22px`), content cards (`16px`), and form inputs (`12px`) step down predictably in radius so nested layers remain proportional.

## Components
- **Primary Button (`.btn`, `.hero-join-submit`):** Solid `#0f172a` pill (`999px`) with `#ffffff` ink, subtle `-1px` lift on hover, `#1e293b` hover background, `0.48` opacity when disabled.
- **Spectral Pill Button (`.spectral-pill-btn`, `.hero-studio-btn`):** `#ffffff` fill framed by a `1px` `Mint -> Rose -> Violet` border gradient (`background-clip` `padding-box` / `border-box`), used sparingly for `Presenter Login`, `Open Studio`, and `Join Session`.
- **Stage Preview & Poll Tracks (`.hero-stage-shell`, `.hero-poll-bar`):** `22px` cloud-white stage housing `999px` pill poll tracks filled with Mint-Violet (`64%`), Rose (`24%`), and Violet (`12%`) washes behind `#0f172a` tabular percentages.
- **Studio Slide Canvas & Hover Toolbars (`.stage-canvas`, `.hover-toolbar`):** Interactive slide canvas supporting live inline rich-text editing (Tiptap), draggable blocks (Interact.js), and floating contextual pill toolbars on hover/focus.
- **Full-Screen Live Dock (`.live-floating-dock`):** Translucent Obsidian bar pinned bottom-center over `100vw x 100vh` presentation stages with slide navigation, voting lock, result visibility, leaderboard toggle, countdown timer, and QR overlay controls.

## Do's and Don'ts
### Do:
- **Do** self-host all fonts (`./fonts/*.woff2`) and static raster plates (`cloud-horizon.png`) via Vite so Helmet strict CSP never blocks assets.
- **Do** keep all functional metadata and chip labels at `>= 0.72rem` (`>= 11.5px`) and placeholders at `#475569` or darker (`>= 4.5:1` contrast).
- **Do** use `1px solid #e2e8f0` dividers and whitespace to organize panels cleanly without nested bordered cards.

### Don't:
- **Don't** place uppercase tracked kicker labels (`01 / ...`) above headings; let headings and copy carry the hierarchy directly.
- **Don't** add infinite pulsing dot keyframe animations or hard Neo-Brutalist offset drop shadows (`4px 4px 0`).
- **Don't** hide initial above-the-fold or full-page sections at `opacity: 0` waiting for scroll observers.
