# CareWork — Clinician dashboard for between-session care

**Live demo:** [care-work.vercel.app](https://care-work.vercel.app/)

CareWork is a React dashboard that helps clinicians manage chronic care between
visits through the concept of **homework**: a bundle of patient tasks
(medication titration, labs, exercise, lifestyle, self-report, education) that
moves through three phases:

1. **Create** — clinician composes the homework.
2. **Evaluate** — outcomes from the patient are reviewed at the next visit.
3. **Iterate** — homework is forked into a new version with changes.

An always-available **AI panel** (DeepSeek) sits at the right of every screen
to help draft, evaluate, and iterate homework against the patient context.

## Security note (please read first)

This app reaches DeepSeek **only through a small server-side proxy**. Your API
key is loaded from a `.env` file in local development, or from the Vercel
project environment in production, and is **never** sent to the browser
bundle. A single-page app cannot hold a real secret; anyone who opens DevTools
can read it.

If you have already pasted a DeepSeek key into chat or any other shared
surface, **treat it as leaked and rotate it** in the DeepSeek dashboard before
using it in `.env` or in Vercel.

## Quick start (local)

```bash
cp .env.example .env
# edit .env and set DEEPSEEK_API_KEY=<your rotated key>

npm install
npm run dev
```

That starts two processes via `concurrently`:

- `dev:web` — Vite at http://localhost:5173
- `dev:api` — Express proxy at http://localhost:8787

Vite proxies `/api/*` to the Express server, so the React code only ever calls
same-origin URLs.

### Scripts

| Script              | What it does                                     |
| ------------------- | ------------------------------------------------ |
| `npm run dev`       | Web + API in parallel                            |
| `npm run dev:web`   | Vite only                                        |
| `npm run dev:api`   | Express only (`tsx watch server/index.ts`)       |
| `npm run build`     | `tsc -b` then `vite build` (output → `dist/`)    |
| `npm run preview`   | Preview the built bundle                         |

## Where things live

```
src/
  components/
    layout/      AppShell, Sidebar, Header, FlowBar mount point
    homework/    CurrentHomeworkView, HomeworkSection, MainTabs, HistoryTimeline, ComposerRail, FlowBar
    ai/          AiDrawer (chat history, context chips, drag-target, MarkdownWithRefs)
    patients/    AddPatientModal (manual + multi-turn chat creation)
    ui/          Icon, ProgressArc, Disclosure, Modal, RefChip
  fixtures/      patients.ts, homework.ts (seed data + EHR excerpts)
  state/         useDashboardStore.ts (Zustand)
  lib/           ai.ts (prompt assembly + /api/chat client), dragToAi, proposals, refs
  styles/        Tailwind entry + paper-sheet skeuomorphism, AI button utilities
  types.ts       Shared domain types

server/
  index.ts       Express POST /api/chat, /api/followups, GET /api/health → DeepSeek
                 (local development only — Vite proxies to this on :8787)

api/
  chat.ts        Vercel Edge Function — same /api/chat contract, used in production
  followups.ts   Vercel Edge Function — /api/followups
  health.ts      Vercel Edge Function — /api/health
```

## How the AI gets context

The right-hand drawer offers **context chips** above the composer:

- Patient summary
- Current homework (sections, tasks, outcomes)
- EHR excerpt
- Recent labs
- Medications

Toggling chips changes the system prompt that the proxy prepends to the
conversation. The system prompt also tells the model which **phase** the
clinician is in (Create / Evaluate / Iterate / View), which keeps suggestions
tight. Any homework element (packet, section, task, note, response,
outcome) can also be **dragged or clicked** onto the AI Copilot — that
attaches it as a "Dropped focus" block in the next system prompt so the model
answers about that specific item.

The proxy posts to `${DEEPSEEK_BASE_URL}/chat/completions` with
`model=${DEEPSEEK_MODEL}` (defaults: `https://api.deepseek.com/v1` and
`deepseek-chat`). DeepSeek's API is OpenAI-compatible, so swapping models or
providers is a one-line change in the environment.

## Out of scope (intentionally)

Authentication, persistence, real FHIR/EHR integration, audit logging, and a
durable patient store. These should slot in cleanly: the proxy is the natural
place to add auth, and the Zustand store can be swapped for a backed
datasource without touching the components.
