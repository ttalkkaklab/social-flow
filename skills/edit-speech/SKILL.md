---
name: edit-speech
description: >
  Revises character voice samples or shot speech; rebuilds affected media.
  Use when the user asks to change a character's line, pronunciation, delivery or voice,
  including "7번 샷 민재 대사 수정", "이 목소리 바꿔", or "fix this line".
  Finds stable shot and line ids, preserves other characters and reports affected outputs.
  Storyboard plans a new episode; produce builds it; this skill repairs an existing one.
argument-hint: "<channel> <episode> <shot, character or quoted line> <change>"
allowed-tools: ["mcp__social-flow__flow_session", "mcp__plugin_social-flow_social-flow__flow_session", "Agent", "mcp__social-flow__host_review", "mcp__plugin_social-flow_social-flow__host_review", "mcp__social-flow__tts_voice_design", "mcp__plugin_social-flow_social-flow__tts_voice_design", "mcp__social-flow__tts_list_voices", "mcp__plugin_social-flow_social-flow__tts_list_voices", "mcp__social-flow__speech_manage", "mcp__plugin_social-flow_social-flow__speech_manage", "mcp__social-flow__acting_review", "mcp__plugin_social-flow_social-flow__acting_review", "mcp__social-flow__tts_review_acting", "mcp__plugin_social-flow_social-flow__tts_review_acting", "mcp__social-flow__storyboard_read", "mcp__plugin_social-flow_social-flow__storyboard_read", "mcp__social-flow__storyboard_check", "mcp__plugin_social-flow_social-flow__storyboard_check", "mcp__social-flow__tts_generate", "mcp__plugin_social-flow_social-flow__tts_generate", "mcp__social-flow__tts_gemini_38", "mcp__plugin_social-flow_social-flow__tts_gemini_38", "mcp__social-flow__tts_elevenlabs_generate", "mcp__plugin_social-flow_social-flow__tts_elevenlabs_generate", "mcp__social-flow__tts_elevenlabs_dictionary", "mcp__plugin_social-flow_social-flow__tts_elevenlabs_dictionary", "mcp__social-flow__astra_audio2video", "mcp__plugin_social-flow_social-flow__astra_audio2video", "mcp__social-flow__seedance_reference", "mcp__plugin_social-flow_social-flow__seedance_reference", "mcp__social-flow__astra_genai_catalog", "mcp__plugin_social-flow_social-flow__astra_genai_catalog", "mcp__social-flow__astra_genai_jobs", "mcp__plugin_social-flow_social-flow__astra_genai_jobs", "mcp__social-flow__tts_route", "mcp__social-flow__tts_catalog", "mcp__social-flow__tts_plan", "mcp__social-flow__tts_execute", "mcp__social-flow__tts_status", "mcp__plugin_social-flow_social-flow__tts_route", "mcp__plugin_social-flow_social-flow__tts_catalog", "mcp__plugin_social-flow_social-flow__tts_plan", "mcp__plugin_social-flow_social-flow__tts_execute", "mcp__plugin_social-flow_social-flow__tts_status", "mcp__social-flow__tts_astra_genai", "mcp__plugin_social-flow_social-flow__tts_astra_genai"]
---
Follow [host evaluation](../_shared/host-review.md) for every requested review.

**Automatic execution policy:** Read [automation guidance](../_shared/automation-guidance.md) first. Creative rules and review findings guide improvements; scores, review/hash/freeze records, CTA choices and intermediate approval steps do not block authorized work. Preserve actual external-action authorization and stop at the artifact the user requested. This policy supersedes older quality-gate wording below.

# Revise shot speech

For episode lines, send the requested wording change to a fresh writer, a directed performance change to a fresh director, and the resulting native-audio take prompt to a fresh implementer. Follow the [episode authoring handoffs](../_shared/production-workflow.md#episode-authoring-handoffs). Preserve the exact approved words in the video request and set separate episode speech to `none`. A character-sheet voice sample remains a separate assignment.

For model routing, follow [model settings](../_shared/model-settings.md). Corrections
reuse the episode's snapshot, explicit overrides and pinned speaker voice; a newer
directory default does not change an existing take's model. Change it only when
the user requests that change. Never silently fall back to another speech engine.

On a channel bound to Google Flow use [Flow voice sync](../_shared/flow-voice.md)
for every sample and read the episode pin from `storyboard/flow-voices.json`.
Use a native video retake for revised lines. Skip standalone casting and synthesis.

Elsewhere, when the user asks to apply the current character sheet, read that character's
shared `voice-selection.json` and identity `tts`, then compare engine, model and
voice ID with `SB_DOC.characters`. That request authorizes updating the named
characters' episode voice pins; a stale episode pin is not the requested voice.
Back up the board, record the scoped change and regenerate affected requested
media. Compare each requested speaker reference with the selected sheet and inspect the actual video plan before rendering. Report other affected episode lines
as stale if they are outside the requested rebuild. A sample-only voice edit or
an unrelated directory-default change still preserves existing episode pins.

Use `speech_manage action:list` on the existing board. Filter by shotId, speaker id/name,
or quoted text. Shot numbers are display positions; stable shotId and lineId are the edit
addresses. If a request matches several lines, report the candidates and clarify only the
ambiguous target. Never replace every occurrence of a name or phrase across the episode.

For an older board, read its existing SB_DOC character voices and narrator from the board
or review HTML. Put that metadata in scenes.js and run `prepare` with the returned revision.
Preparation assigns ids and makes the existing narrator fallback explicit; it does not invent
new character dialogue or voices. Do not silently turn a user's dialogue into narration.

1. Use `update` with the exact lineId, expectedRevision and requested patch. For expression,
   intonation or acting corrections, set `patch.acting` with the line's context, intent,
   emotion, vocal delivery, visible action and optional leadInSeconds/tailOutSeconds.
   It replaces the whole acting object; retain existing fields that still apply, or use
   null to clear it. Do not edit the character-wide stylePrompt for one line's emotion.
   Keep tts (spoken
   spelling) and sub (display spelling) in agreement. A delivery-only change does not authorize
   changing the character's identity voice. Use speaker ids, not display names, in writes.
2. Inspect `invalidated`. Old files remain available and source backups are in
   `.work/speech-history/`. Never overwrite an old take. A voice configuration change affects
   every line spoken by that character; list those lines and regenerate them as a set only
   when the user asked for that voice change.
3. Prepare the revised video prompt with the exact speaker, line and delivery. Keep
   the separate speech engine at `none`. For narration, thoughts and off-camera
   lines, keep visible listeners silent. Check the model's voice capabilities.
   Hold the shot if the requested voice cannot be honored.
4. Follow [video generation and selection](../generate-cut-videos/SKILL.md) for the
   chosen route. Keep the expression, gaze and prop state consistent with adjacent
   shots. Render a new take with native audio for the affected shot or saved group
   only within the authorized scope. Keep the previous take available. Never dub a
   replacement line or mix new narration over an existing take.
5. Verify the selected clip on the storyboard. For a native speech binding that
   needs `attach_video`, supply the current revision, selected capabilities and
   video path. If delivery already exists, rebuild the affected timing, requested
   sidecar and final edit. For a film built with `JOINED`, change the take in its list first
   ([join-cut-videos](../join-cut-videos/SKILL.md)) and pass the new receipt. Preserve unaffected takes. Report the changed shot and
   line IDs, speaker, text, new files and any pending media. A script-only patch
   leaves the video pending.

If the user explicitly requests testing or an adversarial improvement loop, review the
actual media as authorized and preserve the measured findings. A schema or planning pass
does not establish improved acting; report unheard/unplayed output as `not_reviewed`.
An explicitly requested review prepares evidence with `host_review` (`acting_review` and
`tts_review_acting` are its legacy aliases); no external evaluator is called. Do not call
them in ordinary edit-speech runs.

Per-line `acting` supports `direction`/`tags` alongside the richer scene fields above.
It is separate from the pinned identity voice and from visible/off-screen `delivery`. Use `speech_manage` to update
acting, invalidate affected speech, and preserve unchanged takes. Follow
[acting prompts](../produce/references/acting-prompts.md).
An explicitly requested review/improvement loop is permitted within its scope;
normal production continues without scoring or listening approval.

## Character voice age and identity changes

For a new sheet sample or an ElevenLabs recast, use the [character casting instructions](../channel/references/character-identity.md#generate-and-use). For an existing Gemini voice, follow
[Gemini voice design](../_shared/gemini-voice-design.md). Route sample-only edits
to the character identity and sheet; do not rebuild episode media unless requested.
Do not claim an age correction after changing only turn style with the same voice ID.

User preference takes precedence over model voice-age/naturalness scores. Preserve
and apply the exact user-preferred take within the authorized sample scope, record
its hash and the user's selection separately from any unfavorable model review.
Do not replace its intended roughness or character with generic naturalness.
