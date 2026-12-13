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
npm run lint            # ESLint (TypeScript and React hooks rules)
npm run format          # Prettier: rewrite every file in place
npm run format:check    # Prettier: fail if anything isn't formatted
```

Single test file or name:

```bash
npx vitest run src/features/review/ReviewSessionPage.test.tsx
npx vitest run -t "blocks submitting a reading answer"
```

The static checks are type checking (`tsc --noEmit`, part of `npm run build`), ESLint (`npm run lint`, config in `eslint.config.js`) and Prettier (`npm run format:check`, config in `.prettierrc.json`); run all three before pushing.

Requires Node **26+** (`engines` in `package.json`; `.nvmrc`/`.node-version` pin it), which has `Temporal` built in. Use npm (`package-lock.json`), not yarn.

Tests use Vitest with `fake-indexeddb` standing in for Dexie under jsdom.

## Git / PR workflow

This is a solo project. There is no other reviewer — no human, no bot, no CI approval gate — who will ever look at your PRs. Do not wait, pause, or ask permission before merging; that review and that merge are entirely yours to give.

- Always create a PR, even if the user didn't explicitly ask for one. Develop on a feature branch (never commit directly to `main`), commit with a clear message, push, and open a PR against `main` (check for a PR template first).
- Review the PR yourself — nobody else is going to. Use `/code-review` on the diff and fix anything it surfaces.
- Merge the PR yourself once you're happy with it, in the same turn, without waiting on outside activity (reviews, approvals, comments) — none is coming. Don't leave a finished PR open "just in case" someone weighs in.

## Architecture

### Tabs (`src/features/tabs/`)

The app is four tabs under one top bar: **Media** at `/` (journal's language media garden, `features/media/`, storing its data in journal's Firebase Realtime Database through the local-first layer copied into `src/journal/`), **WaniKani** at `/wanikani` (the yomu WaniKani client, `features/wanikani/`, with journal's status widget in `features/wanikani/status/`) **Cards** at `/cards` (everything below) and **Writing** at `/writing` (`features/writing/`: one sheet of Japanese writing per local day, a session timer, and a strip and month calendar of hanko stamps showing which days were written and for how long). Tests for `src/journal/`, `features/media/` and `features/wanikani/status/` run in a separate vitest project (`journal`) with journal's test setup.

### Data model (`src/domain/types.ts`, `src/lib/db/schema.ts`)

`Card` is a discriminated union: `{ kind: "vocabulary", content: VocabularyCardContent } | { kind: "grammar", content: GrammarCardContent }` — vocabulary and grammar cards are structurally different content shapes, not a shared base type. `REVIEW_MODES` (`domain/types.ts`) is the single source of truth for the 6 `ReviewModeId`s (3 per card kind, e.g. `vocab_type_reading`, `vocab_type_word_from_clue`, `grammar_type_construction`); `getReviewModesForCard(card)` derives which modes actually apply to a given card from which optional content fields are filled in.

Dexie DB `benkyou` has tables: `cards`, `scheduling` (one row per card × `ReviewModeId`, so each mode has its own independent FSRS schedule), `reviewEvents` (judgement audit log, used for grading heuristics and undo), `reviewUndo` (single-slot "undo last judgement" snapshot), `media` (image blobs), `timingSamples`, `writingEntries` (one row per local date, keyed `YYYY-MM-DD`, with the text, seconds written that day, the earlier day it was continued from, if any, and corrections someone else made to it, each tagged in erin's words and shown above the words they fix on past days), and the card sync tables (`queuedChanges`, `cardSyncCursors`, `syncedVersions`, `queuedImageUploads`, `missingImages`). FSRS card state is stored serialized (dates as epoch ms) since Dexie doesn't index `Date` well across sync JSON. There are no decks: every card belongs to the one collection.

Adding a new review mode touches: `REVIEW_MODES`/`getReviewModesForCard` (`domain/types.ts`), latency-to-grade thresholds (`lib/srs/time-to-rating.ts`), UI labels (`REVIEW_MODE_LABELS`), how it's answered (`REVIEW_MODE_ANSWERS`) and the expected-answer logic in `reviewFlowHelpers.ts`, and its question, answer input and revealed answer in `features/review/reviewModeViews.tsx`.

### Services (`src/services/`)

- `cards.ts` — CRUD + validation, creates the initial `scheduling` rows for whichever modes `getReviewModesForCard` returns. Every card and schedule write goes through `lib/cardSync/localWrites.ts`, which queues it for sync in the same transaction.
- `review.ts` — the due-queue and grading engine. `getDueQueue(now)` loads due `scheduling` rows, bulk-fetches only the referenced cards, filters to modes still valid for the card, and shuffles while keeping two due items for the same card non-adjacent. Judging: `commitJudgement` saves the row for undo, converts response latency to an FSRS grade (`lib/srs/time-to-rating.ts`; a wrong answer is always "Again") → `applyGrade` (`lib/srs/schedule.ts`, via `ts-fsrs`) computes the next due date.

### Sync (`src/lib/cardSync/`, `src/features/cardSync/`)

Local-first: every change is saved to Dexie and queued (`queuedChanges`, one entry per document) in the same transaction. `createCardSync` runs in the background while signed in, in one tab per user (Web Locks, `features/cardSync/useRunCardSync.ts`). Each sync first catches up on cloud documents whose `changedAt` is newer than the device's cursor (`cardSyncCursors`), applies them in batches of 100, uploads queued images, then sends queued changes. A sync runs 3 seconds after a local change, whenever a Firestore listener reports a cloud change, and when the device comes online; the tab-bar sync button (`ui/SyncButton.tsx`) runs one at once and shows how many changes are waiting.

Firestore holds `users/{uid}/cardsV2`, `schedulesV2` and `writingV2` as `{data, deleted, changedAt: serverTimestamp()}`. Nothing is ever deleted from the cloud: deleting marks `deleted`, and `firestore.rules` refuses deletes there (`npm run test:rules`). Only a queued change from this device can delete a card; a card missing from a cloud read is never treated as deleted. More than 20 incoming card deletions ask first, and refusing restores the cards in the cloud.

Conflicts: a cloud version is only a conflict when this device has an unsent change to the same document and hasn't seen that cloud version before (`syncedVersions` fingerprints). Cards ask the user (`CardConflictModal`); schedules keep the one with the latest review; writing entries ask the user (`WritingConflictModal`) and keep the larger seconds written. Writing entries are never deleted. Images never change once saved: new ones are uploaded before the card that uses them is sent, missing ones download in the background, soonest-due first, and images the cloud doesn't have are remembered in `missingImages`.

A new device starts with an empty database and downloads everything on its first sync. The older `cards`/`scheduling`/`decks`/`tombstones`/`media` Firestore collections are left untouched as a backup.

### Review session UI (`src/features/review/`)

`ReviewSessionPage.tsx` orchestrates a session: builds the queue, runs a `"prompt" | "answer"` phase state machine and times prompt→reveal latency for grading. The queue reads its cards live from Dexie (`useReviewQueue`), so an edit or a sync shows at once, and a card that's deleted or loses the mode under review drops out. Editing a card opens the editor over the review (`ReviewCardEditModal`, the same `CardEditor` the edit page uses). `reviewModeViews.tsx` lists each mode's question, answer input and revealed answer; `ReviewQuestion.tsx` and `ReviewAnswerInput.tsx` render the first two, and `ReviewSessionAnswerPanel.tsx` the revealed answer with the Correct/Incorrect controls. `reviewFlowHelpers.ts` is the shared pure-logic layer: `getExpectedAnswer()` (correct answer per mode/card), `answersMatch()` (comma vs 、 tolerant comparison for multi-gap answers), and per-mode display predicates.

### Japanese-text domain logic

`src/domain/` holds card-content-aware logic: `grammarGaps.ts` (parsing/joining comma-or-、-separated multi-gap answers), `vocabularyContent.ts`/`grammarContent.ts` (predicates like `hasVocabularyPronunciation`, reading-segment extraction), `readingsMap.ts` (greedy longest-match tokenizer turning a phrase→reading map into furigana segments — shared by both card kinds and by `ui/KanjiRuby.tsx`'s `<ruby>` rendering).

`src/lib/japanese/` holds lower-level text utilities not tied to the card model: `normalize.ts` (NFKC normalization, hiragana/kanji/katakana detection, `finalizeReadingAnswer` which fixes wanakana's dangling-romaji-"n" IME issue on submit), `primaryAnswer.ts` (detects "typed the primary word instead of its reading").

Typed reading answers are converted live via wanakana's `toHiragana` IME mode, then finalized on submit before grading.

## UI conventions

- Never use placeholder text in form fields (the greyed-out text inside an empty input). It disappears the moment the user types, is invisible to screen readers by default, and gets mistaken for a filled-in value. Use a `<label>`, help text below the field, or a tooltip instead.

## Configuration

Firebase is optional — copy `.env.example` to `.env.local` to enable sign-in and cloud sync (see `docs/FIREBASE.md`). Cloud project: `benkyou-c1a8b`. Without it the app runs offline-only against IndexedDB.
