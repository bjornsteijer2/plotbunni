# Writer features implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add backup, version history, find and replace, word counts, saved chat, EPUB export, rewrite selection, scene summaries and a continuity check to Plot Bunni.

**Architecture:** Everything stays in the browser. Pure logic goes in `src/lib/` with `node --test` tests. New bulky data gets its own IndexedDB keys in the existing `ProjectDataStore`, because the novel record is rewritten on every change.

**Tech stack:** React 18, Vite 8, IndexedDB, shadcn/Radix, react-i18next, JSZip (installed).

**Spec:** the feature review of 2026-12-31; its requirements are restated in each task.

## Global constraints

- English strings only, in `src/locales/en/translation.json`.
- No server. No new runtime dependency.
- AI requests use `getSamplingParams` and `readChatStream`.
- Nothing may overwrite user text without a confirm or a stored version.
- API tokens never leave the settings store.
- Each task ends with `npm test`, `npm run e2e` and a commit.

## Review focus

1. A full disk or private browsing window: every new write reports failure and loses nothing.
2. Deleting a novel: its versions, chat and summaries go with it.
3. Importing a damaged or foreign backup file: nothing existing changes.
4. A novel of 200,000 words: find, counts and EPUB stay responsive.
5. Text typed in the last 800 ms before an action: flushed before it is read.

## Order

| Phase | Tasks | Why this order |
|---|---|---|
| 1. Safety | 1 tests in repo, 2 persistent storage and backup, 3 version history | Protects writing before anything edits it in bulk |
| 2. Writing tools | 4 find and replace, 5 word counts, 6 saved chat, 7 EPUB | Independent of each other |
| 3. AI | 8 rewrite selection, 9 scene summaries, 10 continuity check | 10 is better with summaries |

## Shared storage interface (built in Task 2, used by 3, 6 and 9)

In `src/lib/indexedDb.js`:

```js
getExtra(novelId, kind)          // kind: 'versions' | 'chat' | 'summaries'; resolves to the value or undefined
setExtra(novelId, kind, value)   // rejects if the transaction aborts
// deleteNovel(novelId) also deletes all three keys, named `${kind}_${novelId}`
```

---

### Task 1: Browser tests in the repo

**Files:** create `e2e/fixtures.mjs`, `e2e/*.test.mjs`, modify `package.json`.

The current scripts (`full`, `safety`, `prompts`, `style`, `retry`, `scroll`) are in a session scratch folder that a reboot can delete. Do this first.

- [ ] Move them into `e2e/`, with the shared novel, mocked AI route and helpers in `fixtures.mjs`.
- [ ] Add `playwright-core` as a dev dependency and `"e2e": "node e2e/run.mjs"`; the runner starts Vite on a free port and stops it.
- [ ] Verify: `npm run e2e` passes with 86 checks. Commit.

### Task 2: Persistent storage and backup

**Files:** create `src/lib/backup.js`, `src/lib/backup.test.js`; modify `src/lib/indexedDb.js`, `src/components/novel/NovelGridView.jsx`, `src/main.jsx`.

**Produces:** the storage interface above; `buildBackup(novels) -> {format: 'plotbunni-backup', version: 1, exportedAt, novels: [{name, data, extras}]}`; `parseBackup(text) -> novels` (throws on anything else).

- [ ] Tests: round trip keeps every field and all three extras; `parseBackup('{}')` and invalid JSON throw; output contains no `apiToken`.
- [ ] Browser tests: deleting a novel removes all three extra keys; a `setExtra` whose transaction aborts rejects and shows an error.
- [ ] Implement, then "Back up all" and "Restore" on the novel grid. Restore always adds copies and never overwrites.
- [ ] Show a reminder when the last backup is over 7 days old and a novel changed since. Store the date in `localStorage`.
- [ ] Call `navigator.storage.persist?.()` at startup and show the result in Settings. Browsers offer this only on HTTPS or `localhost`, so it will not work over the `--host` network address.
- [ ] Browser test: back up, delete a novel, restore, compare. Commit.

### Task 3: Scene version history

**Files:** create `src/lib/versions.js`, `src/lib/versions.test.js`, `src/components/write/VersionHistoryModal.jsx`; modify `AISuggestionModal` callers in `WriteView.jsx`, `AINovelWriterModal.jsx`, `DataContext.jsx`.

**Produces:** `addVersion(list, {sceneId, text, reason, at}) -> list`, where `reason` is `'ai-accept' | 'ai-writer' | 'replace-all' | 'restore' | 'manual'`; `snapshotScenes(sceneIds, reason)` on `useData()`.

- [ ] Tests: empty text and a repeat of the latest text are not added; the 21st version of a scene drops the oldest; other scenes are untouched.
- [ ] Implement, and snapshot **before** each AI accept, AI writer overwrite and restore. `snapshotScenes` returns a promise; await it, and do not overwrite if it fails. Browser test: force the failure and check the scene is unchanged.
- [ ] History button per scene: list with date and reason, preview, restore.
- [ ] Browser test: accept a suggestion, restore, original text returns. Commit.

### Task 4: Find and replace

**Files:** create `src/lib/findReplace.js`, `.test.js`, `src/components/write/FindReplaceModal.jsx`.

**Produces:** `findMatches(scenes, query, {matchCase, wholeWord}) -> [{sceneId, start, end, excerpt}]`; `replaceMatches(text, matches, replacement) -> text`.

- [ ] Tests: special characters such as `.` and `(` match literally; whole word treats accented letters as letters (use `\p{L}`); replacement text containing `$&` is inserted literally; empty query finds nothing.
- [ ] Scope: scene text by default; separate checkboxes for synopses and for concept names and aliases.
- [ ] Preview every match with a checkbox. Flush autosaves, await `snapshotScenes`, then replace.
- [ ] History covers scene text only. Say in the preview that synopsis, name and alias replacements cannot be undone.
- [ ] Tests: text typed just before opening the dialog is found; `findMatches` on 200,000 words takes under 200 ms.
- [ ] Browser test: rename a character across two chapters, undo from history. Commit.

### Task 5: Word counts and daily goal

**Files:** create `src/lib/wordCount.js`, `.test.js`; modify `DataContext.jsx`, `WriteView.jsx`, `NovelOverviewTab.jsx`.

**Produces:** `countWords(text) -> number` (use `Intl.Segmenter`); `dailyProgress(log, today, total, excluded) -> {written, log}`, where `excluded` is the words added today by means other than typing.

- [ ] Tests: Markdown symbols are not words; "don't" is one word; a new day starts at zero; deleting text never shows a negative count.
- [ ] Show counts per scene, chapter and novel.
- [ ] Track the daily total in `DataContext` only, because `WriteView` is mounted twice. Add `dailyGoal` and `wordLog` to the novel, and to import, export and backup.
- [ ] Count only typed and pasted words: add AI accept, AI writer, replace-all and version restore to `excluded`. Test each, and a 200,000-word novel counting without visible typing delay. Commit.

### Task 6: Saved chat history

**Files:** modify `src/components/ai/AIChatModal.jsx`.

- [ ] Load `getExtra(novelId, 'chat')` on open; save when a reply finishes, not for each streamed piece. Keep the last 200 messages.
- [ ] Do not save the "thinking" placeholder or error messages.
- [ ] Browser test: send, reload, history is there; "Reset" clears it for good. Commit.

### Task 7: EPUB export

**Files:** create `src/lib/epub.js`, `.test.js`; modify `src/components/novel/ExportModal.jsx`.

**Produces:** `buildEpub({title, author, cover, chapters: [{title, scenes: [markdown]}]}) -> Promise<Blob>`.

- [ ] Tests: `mimetype` is the first entry and stored uncompressed; `&`, `<` and `>` are escaped; an empty chapter is still valid; cover is optional.
- [ ] Implement with JSZip: EPUB 3 with `container.xml`, OPF, nav and one XHTML file per chapter. Convert headings, emphasis and lists.
- [ ] Verify once with EPUBCheck and one e-reader. Commit.

### Task 8: Rewrite selection

**Files:** modify `WriteView.jsx`, `FocusedEditor.jsx`, `AISuggestionModal.jsx`.

**Produces:** `AISuggestionModal` prop `selectionMode`, which fixes the mode to "modify" and passes only the selected text as `currentText`.

- [ ] Full view: take `selectionStart`/`selectionEnd` from the textarea and keep them before the modal takes focus.
- [ ] Focused view: get the selection through the MDXEditor ref. Check first that it can return and replace a Markdown selection; if not, ship the full view only and say so.
- [ ] Refuse to apply if the text changed while the modal was open. Snapshot before applying.
- [ ] Browser test: rewrite the middle paragraph; the others are unchanged. Commit.

### Task 9: Scene summaries for AI context

**Files:** create `src/lib/summaries.js`, `.test.js`; modify `src/lib/aiContextUtils.js`, Write view.

**Produces:** `textHash(text) -> string`; `contextTextFor(scene, summary) -> string`. Stored as `{[sceneId]: {summary, hash}}`.

- [ ] Tests: a summary whose hash does not match is marked stale and not used; short scenes keep their full text.
- [ ] Pass summaries to the context builder as `baseData.summaries`, keyed by scene ID, from every caller of the `sceneText` strategy.
- [ ] Add `TASK_KEYS.SUMMARY` with a default prompt: "Summarise this scene in under 100 words: who is present, what happens and what changes. Output only the summary."
- [ ] "Summarise scenes" runs on request only, shows how many requests it will make, and can be stopped.
- [ ] When the context is too long, use summaries for older scenes before dropping any lines. The previous two scenes always stay in full.
- [ ] Show the new task in Settings so its model can be chosen. Commit.

### Task 10: Continuity check

**Files:** create `src/components/ai/ContinuityModal.jsx`, `src/lib/continuity.js`, `.test.js`.

**Produces:** `parseFindings(reply) -> [{quote, conflictsWith, explanation}]`.

- [ ] Add `TASK_KEYS.CONTINUITY` with a default prompt: "List statements in the scene that contradict the concepts or earlier events. Reply with a JSON list of objects with quote, conflictsWith and explanation. Reply [] if there are none."
- [ ] Tests: reads a JSON list with or without a code fence; a reply that is not JSON is shown as plain text, not dropped.
- [ ] Send one scene, its linked concepts and the summaries of earlier scenes. Read only: it never edits.
- [ ] State in the dialog that findings may be wrong.
- [ ] Browser test with a mocked reply. Commit.

## Not included

- Two tabs on one novel overwriting each other.
- The AI Horde key in `.env`.
