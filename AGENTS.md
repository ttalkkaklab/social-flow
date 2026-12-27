# AGENTS.md — working rules for this repository

social-flow is a Claude Code and Codex plugin with 45 skills, four authors, five reviewer agents, and one bundled
MCP server. [README.md](README.md) is the source of truth for structure and the tool
list; [CLAUDE.md](CLAUDE.md) holds the stage-to-directive routing table, the 2026-10-18
owner decisions, the test rules, the branch flow and the commit rules;
[docs/directives](docs/directives/README.md) holds the owner's dated production directives
(the later date wins). **Read CLAUDE.md and the directive file for your stage before you
write anything** — no checker runs on docs, comments or tool descriptions, so the writer
holds the style line with the D8 scan in the
[style ban](docs/directives/production-and-editing.md#style-ban-report-style-stative-verbs-user-directive-2026-08-12).

For outfit previews and shots that show a character's body, follow the
[character build instructions](docs/directives/character-and-assets.md#character-build-across-outfits-user-directive-2026-11-29).

On Flow-bound channels including Isekai Minimap, sync every new or revised
character sheet to Google Flow, even outside the episode cast or when rendering
with GenAI. For unbound channels, keep ElevenLabs `eleven_v4` for the first sample.
Follow [character registration and voice matching](docs/directives/character-and-assets.md#character-registration-and-voice-matching-user-directive-2026-12-23).
Keep the original voice until a matching Flow sample passes review. Pin the
downloaded WAV on the sheet for GenAI and reuse its linked voice ID in Flow.

Before any Google Flow work on an episode — including shot image generation, shot sync,
drafts, video generation, batches, or direct Flow editor prompting — register every
non-`voiceOnly` episode character in the bound Flow project first via `flow_session`
(`sheets` → `sync {sheets: true}` → `character`). Follow the
[Google Flow character registration directive](docs/directives/character-and-assets.md#google-flow-character-registration-before-any-flow-work-user-directive-2026-12-19).

## Codex image routing

For 이세계 미니맵 (`isekai-minimap`), use the latest Nano Banana in Google Flow
through Ego Lite at **2K** for every image and edit. Register reviewed 2K originals
directly and preserve existing higher-resolution assets. Follow the
[channel image directive](docs/directives/channel-overrides.md#isekai-minimap-images-user-directive-2026-12-23).

For 쫑긋클럽 (`ears-up-club`, channel slug `dancegirl`), default to local Qwen-Image 2.1 Turbo on MLX-Serve for batches of image drafts. Use **864×1536** for 9:16 and **1536×864** for 16:9. Use Codex's built-in `image_gen` at 2K for all other images and edits, including final versions of selected drafts. Follow the [channel image directive](docs/directives/channel-overrides.md#ears-up-club-images-user-directive-2026-12-21). Google Flow remains the video provider for this channel.

For all other channels, generate and edit images in Google Flow through Ego Lite. Default to Nano Banana at 2K. Verify the selected model and output resolution. If unavailable, report the limitation and ask before switching tools or resolution. This overrides older image routing instructions, including host defaults and readable text rules.

## Contribution language

Write repository contributions and GitHub communication in English, including
code comments, commit messages, issues, pull requests, and review replies.
Follow [the contributor style guide](CONTRIBUTING.md#style) for language-specific
materials. Use the user's language in direct conversations with them.

## GitHub authentication — owner directive, 2026-10-16

For this `ttalkkaklab/social-flow` repository, prefer the environment variable
`TTALKKAKLAB_GITHUB_TOKEN` over generic `GITHUB_TOKEN` or `GH_TOKEN`. Before push,
PR creation or merge, use it for both `GH_TOKEN` and `GITHUB_TOKEN` in the command's
environment. This also lets Git's configured `gh auth git-credential` helper use
the correct account. Verify the account with `gh api user --jq .login` and the
repository's push permission; do not assume the generic token belongs to ttalkkaklab.
Never print a token, put it in a remote URL, persist it in a file or change global
authentication for this task. If the dedicated variable is absent or lacks access,
report that specific blocker without revealing its value.

## Tool lanes — one lane each

These are the lanes the skills are allowed to name. A skill's `allowed-tools` may
list the plugin's own server and nothing else; a host CLI's native media tools are not MCP
tools and never appear there.

| Job | Lane | Not allowed |
|---|---|---|
| Driving a browser | `ego lite` (`ego-browser`, a tool of the user's machine) | claude-in-chrome, chrome-devtools MCP, any other browser automation |
| Rendering or screenshotting a page | headless Chrome via `skills/produce/references/capture-frames.sh` | browser MCP servers |
| Images and video where the host CLI ships its own media tools (Codex `image_gen`; Grok `image_gen` · `image_edit` · `image_to_video` · `reference_to_video`) | the saved model choice in `.social-flow/models.json` governs (user directive 2026-10-16); ASTRA GenAI is the image setup recommendation (2026-10-18), a supported host tool is the video setup recommendation, and a fallback after a failed host call is asked for, never silent | any external MCP server |
| New music | Latest Google Lyria, verified against Google's documentation and the account before generation. Save engine `lyria` and the verified model (`lyria-4` on 2026-12-27). Follow [music routing](skills/_shared/music-routing.md). | Substitution when the latest version is unavailable. Keep the request pending and report why. |
| Images, video, voice, search otherwise | `mcp__social-flow__*` and its plugin-install form `mcp__plugin_social-flow_social-flow__*` — the server this plugin ships | any external MCP server |
| Web search with no `SERPAPI_API_KEY` or Naver pair | the host's `WebSearch` tool — the one allowed search fallback | any external MCP server |
| Reading an image | the `Read` tool, which takes images natively | vision MCP servers |

**ego lite has no fallback.** It is macOS-only. Where it is missing, the skill says
so and stops; it does not reach for a second browser. Two of these lanes exist
because a fallback lane rotted in place — six `chrome-devtools` tools and eighteen
`claude-in-chrome` tools sat in `allowed-tools` for versions after the servers were
gone from every machine that runs this plugin.

## Local GenAI connection — owner directive, 2026-11-07

2026-11-24: the GenAI gateway no longer binds MLX servers (`mlx-serve`,
`mlx-audio`). A local gateway on that version cannot serve `qwen-image-fast` or
the MLX `voxcpm2` binding described below. MLX images go through the direct
`mlx` lane (`mlx_image_generate` / `mlx_image_edit`); `voxcpm2` speech is served
by the production gateway, whose voices must be registered there first.

For `/Volumes/data/story/insight`, `astra-genai-native` / `qwen-image-fast` means
the local GenAI gateway at `http://127.0.0.1:18081`, backed by MLX Serve
(`qwen-image-2.1-turbo`). Before generation, verify the image endpoint and credential
are available to the **MCP server process**, then call `astra_genai_catalog kind:image`
and confirm that alias and protocol. A shell's environment is not evidence that an
already-running MCP server inherited it. Forward `ASTRA_GENAI_IMAGE_URL` and
`ASTRA_GENAI_IMAGE_API_KEY`; speech uses the corresponding `SPEECH` variables.
Keep the existing remote video route separate. Never print or persist secret values.
For a Codex STDIO connection, include the six `ASTRA_GENAI_*` names (base URL/key,
image URL/key and speech URL/key) in `mcp_servers.social-flow.env_vars`; write variable
names only. Verify a fresh connection with that whitelist. Updating config does not
change the environment of a server that is already running.

If a call unexpectedly reaches `https://genai.astravision.co.kr`, returns an empty
model list or says `Model capability is disabled`, compare its receipt's `baseUrl`
with the last successful receipt. Restore the same local route before proposing a
different model or asking the user to select one. Check uncertain requests before
retrying; do not discard their receipts. A fresh invocation of this plugin's own
MCP server may inherit the correct shell environment when the session's connection
is stale. Verify recovery with an actual requested image and its local receipt.

## Images containing text

Outside Codex, for every new image generation or edit that must display or preserve readable text,
use **GPT Image 2 (`gpt-image-2`)**. This owner directive (2026-10-18) overrides saved
image defaults and the host-first lane above. Verify the host model or use the
plugin GPT Image adapter; never assume `host-managed` identifies GPT Image 2.
See [image routing](skills/_shared/image-routing.md) for
scoped selection, unavailable-model handling and text inspection.

## Skill frontmatter

- **`description` is the routing surface.** Codex truncates it to about 76
  characters (measured on codex-cli 0.149.1), so the first clause has to say what
  the skill does and where it stops. Trigger phrases come after that clause.
- Keep it under 1,024 characters, and keep `<angle>` placeholders out of it — write
  `data/[channel]/episodes/[topic]/` instead.
- Where two skills could catch the same request, each description says the boundary
  in its own words. story writes prose · storyboard directs scenes and shots · prompt writes generation text · glossary reads terms. An explicit storyboard request retains its combined planning scope. Produce builds an
  approved episode · autoproduce runs both unattended.
- `argument-hint` stays. Codex ignores the field and loads the skill anyway
  (measured: every skill present in `codex debug prompt-input`), and Claude Code uses it.
- `allowed-tools` names each of this server's tools twice: `mcp__social-flow__<tool>` (a
  project `.mcp.json`, Codex) and `mcp__plugin_social-flow_social-flow__<tool>` (a Claude
  Code marketplace install). Claude Code permission rules match a plugin server only in the
  plugin form, so the bare name alone pre-approves nothing there. skill-lint holds the pair.
- Never put `disable-model-invocation: true` on a `grow-*` skill — besides hiding it from
  the model, it stops a scheduled task or `/loop` from running the skill.

## Before you say it works

```bash
cd server && npm run check           # build + contract tests
cd .. && node skills/platform-guide/references/skill-lint.js
```

`skill-lint.js` checks the frontmatter rules above, the tool lanes, and that no
skill points at a reference file that isn't there. Both run in CI
(`.github/workflows/check.yml`) — a green local run is what a PR needs.

New tests follow CLAUDE.md's "Tests — few, one file per module" section: add cases to
the tested module's existing file, and only for behavior the change adds or alters.
`server/test/test-layout.test.mjs` rejects a test file named after no module.

Anything under `data/` is a local artifact and never gets committed. `server/dist/`
is a build artifact that **must** be committed, because marketplace installs never
run `npm install`.

## Worktree path — user directive, 2026-10-10

- Create new worktrees under `.worktree/<name>/` inside this repository's primary checkout root.
- When working from a linked worktree, use the first `worktree` path from `git worktree list --porcelain` as the primary root. Do not nest another worktree inside the current directory.
- Do not create worktrees in `.worktrees/`, sibling directories next to the repository, or shared worktree folders. This directive takes precedence over ASTRA and other tool defaults.
- Keep `/.worktree/` in `.gitignore`. In this workspace, you can create a worktree with `git wt-add <name> <new-branch> [base-branch]`.
- If the alias is unavailable, run `git worktree add -b <new-branch> .worktree/<name> <base-branch>` from the primary root, following the existing branch policy.
- Verify merge status and uncommitted changes before cleaning up with `git worktree remove`. Preserve unfinished work and local data, and use `git worktree move` when relocating a worktree.
