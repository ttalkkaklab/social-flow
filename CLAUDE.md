# social-flow — Project instructions

Channel-based short-form/long-form content pipeline Claude Code plugin.

## Stage-to-Directive Routing

Read the domain directive file for the stage you are working on before making edits. Precedence: the later-dated directive wins. Index: [docs/directives/README.md](docs/directives/README.md).

| Stage / Topic | Canonical Tracked Directive File |
|---|---|
| Story, synopsis, hooks, clichés, reality check | [docs/directives/story-and-opening.md](docs/directives/story-and-opening.md) |
| Storyboard, shot-video v2, H3 pairs, camera, animatics | [docs/directives/storyboard-and-shot-video.md](docs/directives/storyboard-and-shot-video.md) |
| Character sheets, outfits, `eleven_v4` voices, props | [docs/directives/character-and-assets.md](docs/directives/character-and-assets.md) |
| Project setup, model routing, GPT Image 2, local GenAI, music/prompts | [docs/directives/media-routing-and-local-genai.md](docs/directives/media-routing-and-local-genai.md) |
| Production order, no marks over video, 3D slides, Korean style ban | [docs/directives/production-and-editing.md](docs/directives/production-and-editing.md) |
| Uploads, TikTok private cover, Character LIVE | [docs/directives/publishing-and-live.md](docs/directives/publishing-and-live.md) |
| Channel-specific overrides (`ears-up-club`, `isekai-minimap`) | [docs/directives/channel-overrides.md](docs/directives/channel-overrides.md) |

## Standing Content & Asset Rules (Summary)

- **Episode order** (2026-12-27): story, storyboard, sets and props in Blender at the highest quality, Blender staging stills and contact sheets (`clips:"none"`), edits from the board and sheets, photoreal checks of outfits, props and backgrounds, then shot images (requiring both the Blender composition PNG and real background panel) and video. Blender previz movies (`clips:"all"` / `"moves"`) are optional and run only on explicit user request, concurrently per shot in separate sessions (`docs/directives/production-and-editing.md`).
- **Nothing is drawn over video** (2026-09-05, 2026-10-17): no subtitles, labels, arrows or marks over moving video; use HTML/3D studio-stage slides (`docs/directives/production-and-editing.md#nothing-is-drawn-over-video-explanation-is-an-html-slide-user-directive-2026-09-05`).
- **Korean prose style ban** (2026-08-12): avoid report-style stative verbs in docs/comments/prose (`docs/directives/production-and-editing.md#style-ban-report-style-stative-verbs-user-directive-2026-08-12`).
- **Images containing text** (2026-10-18): always use **GPT Image 2 (`gpt-image-2`)** (`docs/directives/media-routing-and-local-genai.md#directory-model-selection-user-directive-2026-10-16`).
- **Character build & voices** (2026-12-23): preserve build across outfits. On Flow-bound channels, sync every registration and sheet revision to Flow. Compare existing voices before pinning the downloaded Flow WAV as the shared GenAI and Flow reference (`docs/directives/character-and-assets.md`).
- **Google Flow character registration** (2026-12-19): register every non-`voiceOnly` episode character in the bound Flow project before any Flow image generation, shot sync, draft, video generation, batch, or direct editor work (`docs/directives/character-and-assets.md#google-flow-character-registration-before-any-flow-work-user-directive-2026-12-19`).
- **New generated boards** (2026-12-13): use shot-video v2 continuous shots up to 14 s (`docs/directives/storyboard-and-shot-video.md#continuous-shots-and-ordered-references-owner-directive-2026-12-13`).

## Contribution language (user directive, 2026-11-22)

Use English for repository contributions and GitHub communication, including
documentation, code comments, commit messages, issue and discussion posts, pull
request titles and descriptions, reviews, and replies. Follow
[the contributor style guide](CONTRIBUTING.md#style) for language-specific materials.
Use the user's language in direct conversations with them.
## Owner decisions (2026-10-18)


- Precedence: the later-dated directive wins, and a superseded sentence is deleted in place, not kept under a banner.
- Delivered video is subtitle-free, including speech (2026-10-17): no subtitle, caption, label or mark of any kind over a moving picture; a separate SRT only when the user asks.
- Korean style S1 findings (`check-style.py`) are suggestions, never execution gates.
- The Threads server gate is removed: the draft/body-hash binding stays, reviews are hash-bound evidence, and no score, P0 label or gate file blocks a post.
- Keep review movies local. Use production change stills for gateway H3 and dedicated Blender cuboid tracks for premium staged action with video reference support.
- The production ratio is a planning target and cost ceiling: the band's upper bound and the budget are enforced, the lower bound is not.
- Every YouTube upload starts `private`; `youtube_update` flips it to public, and growth loops run the same sequence under the approved plan.
- Channel assets (logos, intros, growth images) follow `.social-flow/models.json` like episodes; initial image setup recommends ASTRA GenAI; video setup recommends a supported host tool.
- `treatment:"footage"` is a retired route and a hard execution error.
- An unattended run without complete settings reports `project_setup_required` and defers authoring.
- Initial style, ratio and format are asked once at project setup, then reused.
- The static-ground limit is guidance.
## Tests — few, one file per module (user directive, 2026-10-18)

`server/test/` grew from 9 files on 2026-08-23 to 126 files and 2,314 cases on
2026-10-18, mostly because every task added its own file named after its directive.
This section overrides the test-writing defaults of TDD, test-scenario and similar skills.
On 2026-11-02 the suite was cut again from 2,703 cases (35 s) to about 1,580 (17 s), keeping a
case only where a miss is costly: money (budgets, ledger, no re-submission), public posting,
security boundaries, data integrity, the rules this file keeps, branchy pure logic, real
regressions and the tool-surface contract. On 2026-12-23 the same rule cut it from 2,272
cases to about 1,320.

- **One file per module.** `render-routing.js` (or `render-routing.ts`) is tested in
  `server/test/render-routing.test.mjs`. Add cases to the module's file; create a file
  only for a new module. `test-layout.test.mjs` fails on a test file whose name matches
  no module and lists the few cross-cutting exceptions.
- **Test what changed.** Add a case only for behavior the change adds or alters and no
  existing case covers. A bug fix adds one regression case. A directive is not a test
  list: don't restate CLAUDE.md or a skill as assertions, and don't test skill prose.
- **Removed behavior takes its tests with it.** When a directive drops a gate, delete
  the gate's cases. Add a "never requires X" case only after X actually came back.
- **Assert structure, not prose.** Check a finding's level or code, returned fields or
  the exit status. Match message wording only where the wording is the contract.
- **Cheapest level that proves it.** Call the function directly. Keep one spawned-CLI or
  ffmpeg case per command path, on synthetic fixtures a few frames long.
- **No real waiting.** `npm test` runs in about 30 s. Advance the clock instead of
  sleeping through polls and rate limits (see the top of `astra-video-client.test.mjs`)
  and clear every timer a case starts.
- **Hermetic runs.** `npm test` loads `server/test/isolate.mjs` into every file: it drops the
  shell's provider keys and gateway URLs and gives each file an empty home, so your own
  `~/.config/social-flow` (`.env`, `disabled-tools.json`, tokens) never changes a result.
  Blender and Chrome stay found. Every Chrome launch passes `--use-mock-keychain`: the empty home
  has no login keychain, and without the flag macOS pops a "keychain cannot be found" dialog. Run one file the same way:
  `cd server && node --import ./test/isolate.mjs --test test/<module>.test.mjs`. A provider whose
  variables use a new prefix adds it to `PROVIDER` in `isolate.mjs`.
- **Readable over DRY.** Inputs that decide the result stay in the test body. Shared
  setup is a factory with defaults, not a `beforeEach` that hides them.

Background and sources: [test design references](https://github.com/ttalkkaklab/social-flow/blob/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-10-18-test-class-practices/README.md).
## Docs — what the tree keeps (pruned at the user's request, 2026-12-23)

`docs/` went from 506 tracked files to 33: the user manual, the owner directives and the files the
manual's build reads. References a skill reads at run time moved into that skill. Blueprints, loop
reports and research notes left the tree; cite them by commit, as the links to `7b274f7a` do.
## GitHub authentication

For this repository, prefer `TTALKKAKLAB_GITHUB_TOKEN`. Apply it to both `GH_TOKEN`
and `GITHUB_TOKEN` only in the Git/gh command environment, as described in
`AGENTS.md`. Check the account and repository push permission before publishing
branches or merging PRs. Never log, persist or embed the token in a remote URL.
## Branch strategy

```
feat/<name> | fix/<name>  (integration)  →  dev  →  staging  →  main
```

- Sprint work happens in a `feat/sprint-<N>-<name>` worktree and PRs into the integration branch.
- Promotion goes `dev → staging → main`, in that order. Never straight to `main`.
- Keep remote work branches after merge (history, rollback). Clean up local sprint branches only.
## Commits and secrets

- Never commit `.env*`, `*.pem`, `*.key`, or any credentials/secrets (already in `.gitignore`).
- Nothing under `data/` gets committed — the one exception is `data/README.md`,
  which documents the structure. Channel profiles, storyboards, images, videos,
  and branding assets are local artifacts; this repo holds only plugin code and skills.
- Conversely, `server/dist/` is a build artifact but **must be committed** — `.mcp.json`
  runs `${CLAUDE_PLUGIN_ROOT}/server/dist/bundle.js` directly with no build or install
  step. The bundle is self-contained (dependencies inlined via esbuild) because
  marketplace installs never run `npm install` — an unbundled entry dies with
  `ERR_MODULE_NOT_FOUND` there. After editing `server/src/`, run `npm run build`
  and commit dist (per-module output for tests + `bundle.js`) along with it.
- API keys are injected via shell environment variables, not `.mcp.json`.
## Multi-session caution

Multiple Claude Code sessions work in this repo at the same time.
Before committing or merging, check `git status` and recently modified files
(`find . -mmin -30`) so you don't sweep up files another session is editing.
## Worktree path

Create worktrees under `.worktree/<name>/` in the primary checkout root, even when running from a linked worktree. Follow the 2026-10-10 user directive in `AGENTS.md`; it takes precedence over ASTRA and other tool defaults.
