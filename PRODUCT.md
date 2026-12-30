# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Presenters:** Teachers, workshop hosts, and speakers running live interactive sessions from a laptop or projector display.
- **Participants:** Audience members in physical classrooms, auditoriums, or remote calls joining from phones without creating an account.

## Product Purpose

Klyro enables presenters to author interactive multiple-choice poll and quiz decks ahead of time, project a live presentation stage with an instant join code and QR pass, and collect real-time audience votes and quiz scores with zero participant friction.

## Positioning

A zero-friction live polling and quiz platform combining a full-screen Mentimeter-style presentation stage, rich inline slide customization, quiz speed-bonus scoring with live podium leaderboards, and strict one-vote-per-participant PostgreSQL integrity.

## Operating Context

- **Landing (`/`):** Introduces Klyro, lets participants jump directly into a session by 6-character code, and links presenters to the Studio.
- **Presenter Studio (`/presenter`):** Deck management (Grid/List, starter templates, search), 3-pane slide editor (draggable slide filmstrip, rich-text/resizable canvas with hover-only formatting toolbars, tabbed 4-section inspector), past session analytics, and a full-screen presentation stage (`100vw × 100vh`) with floating bottom dock, toggleable QR/join overlays, countdown timer, and live quiz podium.
- **Participant Room (`/join`, `/join/:code`):** Mobile-first accountless join flow with display name entry for the quiz leaderboard, real-time question sync over WebSockets with reconnect recovery, live results, answer feedback, and rank display.

## Capabilities and Constraints

- Express 5 + PostgreSQL + WebSocket backend (`src/`), Vite + TypeScript + vanilla CSS frontend (`client/`), served under strict `helmet()` CSP (no inline scripts or external unverified CDN assets).
- Authoring libraries: Tiptap (rich slide title), Interact.js (freeform block positioning), SortableJS (slide & option reordering), Chart.js (vertical, horizontal, donut, and pie charts).
- Existing DOM IDs used by Playwright E2E and client scripts must stay functional.
- All numeric metrics or preview copy shown on the landing page must remain clearly synthetic/illustrative where not backed by live metrics.

## Brand Commitments

- **Product Name:** Klyro
- **User-Stated Visual Direction (2026-12-31):** Clean Modern Studio SaaS aesthetic (crisp light workspace + dark presentation stage, replacing the prior Neo-Brutalist style).

## Accessibility & Inclusion

- Meet WCAG AA contrast (>= 4.5:1 body/placeholder text, >= 3:1 large text), minimum 11px functional UI copy, visible keyboard focus states, and full responsiveness on both mobile phones (`/join`) and desktop/projector screens (`/presenter`).
