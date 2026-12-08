# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Benkyou is a local-first Japanese SRS (FSRS spaced repetition) flashcard app. React + TypeScript SPA built with Vite, runs as a PWA. Local-first with IndexedDB (Dexie); optional Firebase (Auth + Firestore + Storage) sync when `.env.local` is configured — without it the app works fully offline.

## Commands

```bash
npm install
npm run dev            # Vite dev server, http://localhost:5173
npm test                # vitest run — full suite
npm run test:rules      # Firestore security rules, against the emulator (needs Java)
npm run build           # tsc --noEmit && vite build (output: build/)
npm run preview         # preview the production build
npm run format          # Prettier: rewrite every file in place
npm run format:check    # Prettier: fail if anything isn't formatted
```

Single test file or name:

```bash
npx vitest run src/features/review/ReviewSessionPage.test.tsx
npx vitest run -t "blocks submitting a reading answer"
```

There is no ESLint config or `lint` script despite `eslint` being a devDependency. Type checking (`tsc --noEmit`, part of `npm run build`) and Prettier (`npm run format:check`, config in `.prettierrc.json`) are the static checks; run both before pushing.

Requires Node **26+** (`engines` in `package.json`; `.nvmrc`/`.node-version` pin it), which has `Temporal` built in. Use npm (`package-lock.json`), not yarn.

Tests use Vitest with `fake-indexeddb` standing in for Dexie under jsdom.

## Git / PR workflow

This is a solo project. There is no other reviewer — no human, no bot, no CI approval gate — who will ever look at your PRs. Do not wait, pause, or ask permission before merging; that review and that merge are entirely yours to give.

- Always create a PR, even if the user didn't explicitly ask for one. Develop on a feature branch (never commit directly to `main`), commit with a clear message, push, and open a PR against `main` (check for a PR template first).
- Review the PR yourself — nobody else is going to. Use `/code-review` on the diff and fix anything it surfaces.
- Merge the PR yourself once you're happy with it, in the same turn, without waiting on outside activity (reviews, approvals, comments) — none is coming. Don't leave a finished PR open "just in case" someone weighs in.

## Architecture

### Tabs (`src/features/tabs/`)

The app is three tabs under one top bar: **Media** at `/` (journal's language media garden, `features/media/`, storing its data in journal's Firebase Realtime Database through the local-first layer copied into `src/journal/`), **WaniKani** at `/wanikani` (the yomu WaniKani client, `features/wanikani/`, with journal's status widget in `features/wanikani/status/`) and **Cards** at `/cards` (everything below). Tests for `src/journal/`, `features/media/` and `features/wanikani/status/` run in a separate vitest project (`journal`) with journal's test setup.

### Data model (`src/domain/types.ts`, `src/lib/db/schema.ts`)

`Card` is a discriminated union: `{ kind: "vocabulary", content: VocabularyCardContent } | { kind: "grammar", content: GrammarCardContent }` — vocabulary and grammar cards are structurally different content shapes, not a shared base type. `REVIEW_MODES` (`domain/types.ts`) is the single source of truth for the 6 `ReviewModeId`s (3 per card kind, e.g. `vocab_type_reading`, `vocab_type_word_from_clue`, `grammar_type_construction`); `getReviewModesForCard(card)` derives which modes actually apply to a given card from which optional content fields are filled in.

Dexie DB `benkyou` has tables: `decks`, `cards`, `scheduling` (one row per card × `ReviewModeId`, so each mode has its own independent FSRS schedule), `reviewEvents` (judgement audit log, used for grading heuristics and undo), `reviewUndo` (single-slot "undo last judgement" snapshot), `media` (blobs + cached digest for sync comparisons), `tombstones`, and `syncOutbox`. FSRS card state is stored serialized (dates as epoch ms) since Dexie doesn't index `Date` well across sync JSON.

Adding a new review mode touches: `REVIEW_MODES`/`getReviewModesForCard` (`domain/types.ts`), latency-to-grade thresholds (`lib/srs/time-to-rating.ts`), UI labels (`REVIEW_MODE_LABELS` in `reviewFlowHelpers.ts`), and the per-mode expected-answer/typing logic in `reviewFlowHelpers.ts`.

### Services (`src/services/`)

- `cards.ts` — CRUD + validation, creates the initial `scheduling` rows for whichever modes `getReviewModesForCard` returns, marks the card as edited this session (`lib/sync/sessionEdits.ts`).
- `decks.ts` — deck CRUD; deleting a deck cascades tombstones across its cards/scheduling/media. Also holds the single-doc push helpers (`pushCardRemote`/`pushSchedulingRemote`/`pushAllSchedulingForCard`) and `pushSessionEditsNow`.
- `review.ts` — the due-queue and grading engine. `getDueQueue(now)` loads due `scheduling` rows, bulk-fetches only the referenced cards, filters to modes still valid for the card, and shuffles while keeping two due items for the same card non-adjacent. Judging: `prepareJudgement` snapshots the row for undo → `commitJudgement` converts response latency to an FSRS grade (`lib/srs/time-to-rating.ts`; a wrong answer is always "Again") → `applyGrade` (`lib/srs/schedule.ts`, via `ts-fsrs`) computes the next due date.
- `bulkImport.ts` — persists a parsed `BulkImportPayload` into Dexie and pushes it to remote in batches.

### Sync (`src/lib/sync/`)

Every mutation writes to Dexie first and is immediately usable offline. There is no startup sync, no tab-visibility-triggered sync and no debounced background push. The one automatic sync is an idle sync: after 5 minutes with no input activity while signed in, `SyncContext` runs `syncNow` (`lib/sync/useIdleSync.ts`). Otherwise syncing is one of three explicit user actions, all going through `SyncContext` (`useSync()`):

- **Sync now** (`syncNow`, global "Sync" button `ui/SyncButton.tsx`) — a full two-way `runFullSync`: pull a remote snapshot → apply tombstones (deletions win if newer than the entity) → per-entity conflict resolution by `updatedAt` (real conflicts surface to the user via `SyncConflictModal`) → media sync by content digest (only differing blobs move) → push anything local-only or local-newer. First runs a cheap no-op short-circuit: if `lastSyncedAt` (localStorage) is set, the full pipeline last actually ran within `MAX_SHORT_CIRCUIT_INTERVAL_MS` (tracked separately as `lastFullSyncAt`, since `lastSyncedAt` itself advances on every short-circuited pass too and can't bound staleness on its own), and local has decks/cards/scheduling all non-empty, it checks — via indexed Dexie range queries and tiny Firestore `where(...">"...)`/count-aggregation queries, not full downloads — whether anything changed on either side since; if nothing did, it skips straight to a media-hydration retry and returns. Otherwise (or on any doubt, or if that check throws) it falls through to the full pipeline above. Writes during merge re-check tombstone/staleness inside the same Dexie transaction to close races against concurrent user edits mid-sync. `ui/SyncButton.tsx` is rendered in the top tab bar (`features/tabs/TabBar.tsx`) on every page (hidden when offline-only or signed out) and is the only manual sync trigger left in the UI.
- **Upload changes** (`pushNow`, review "all done" screen `ReviewSessionComplete`) — `runPushOnly`: pushes all local-only/local-newer decks/cards/scheduling/media to Firestore, no pull, no conflict prompts.
- **Sync edits** (`syncEditsNow` → `pushSessionEditsNow` in `services/decks.ts`) — pushes only the cards created/edited this browser session (tracked by `lib/sync/sessionEdits.ts`, populated by `saveCard`, mirrored to localStorage so a refresh before syncing doesn't forget which cards are still pending), unconditionally overwriting whatever's remote — no merge, no conflict check. Still exposed on `SyncContext` but has no UI trigger since `SyncButton` switched to full two-way sync.

`SyncContext.syncNow`/`pushNow`/`syncEditsNow` share one in-flight guard so they can't race against Firestore concurrently; a call while another is running just joins it.

### Review session UI (`src/features/review/`)

`ReviewSessionPage.tsx` orchestrates a session: builds the queue, runs a `"prompt" | "answer"` phase state machine, times prompt→reveal latency for grading, and supports resuming mid-session via `resumeCardId`/`resumeModeId`/`resumePhase` URL params (e.g. returning from editing a card). `ReviewSessionPromptBody.tsx` renders the mode-specific question/typing input; `ReviewSessionAnswerPanel.tsx` renders the revealed answer and Correct/Incorrect controls. `reviewFlowHelpers.ts` is the shared pure-logic layer: `getExpectedAnswer()` (correct answer per mode/card), `answersMatch()` (comma vs 、 tolerant comparison for multi-gap answers), and per-mode display predicates.

### Japanese-text domain logic

`src/domain/` holds card-content-aware logic: `grammarGaps.ts` (parsing/joining comma-or-、-separated multi-gap answers), `vocabularyContent.ts`/`grammarContent.ts` (predicates like `hasVocabularyPronunciation`, reading-segment extraction), `readingsMap.ts` (greedy longest-match tokenizer turning a phrase→reading map into furigana segments — shared by both card kinds and by `ui/KanjiRuby.tsx`'s `<ruby>` rendering).

`src/lib/japanese/` holds lower-level text utilities not tied to the card model: `normalize.ts` (NFKC normalization, hiragana/kanji/katakana detection, `finalizeReadingAnswer` which fixes wanakana's dangling-romaji-"n" IME issue on submit), `primaryAnswer.ts` (detects "typed the primary word instead of its reading").

Typed reading answers are converted live via wanakana's `toHiragana` IME mode, then finalized on submit before grading.

## UI conventions

- Never use placeholder text in form fields (the greyed-out text inside an empty input). It disappears the moment the user types, is invisible to screen readers by default, and gets mistaken for a filled-in value. Use a `<label>`, help text below the field, or a tooltip instead.

## Configuration

Firebase is optional — copy `.env.example` to `.env.local` to enable sign-in and cloud sync (see `docs/FIREBASE.md`). Cloud project: `benkyou-c1a8b`. Without it the app runs offline-only against IndexedDB.
