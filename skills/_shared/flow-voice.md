# Character samples on Google Flow channels

A channel with a project binding in `.work/google-flow/session.json` uses only
Google Flow for character samples, including voice-only roles, new voices and
retakes. Keep the chosen video route. Do not synthesize a sample elsewhere,
extract dialogue from footage or dub the episode. Leave separate speech at
`none`. Do not change an established voice without the user's instruction.

## Before a voice request

Use the bound Ego Lite profile, Korean desktop UI and an empty dedicated space.
Register the entire non-voice-only episode cast first. Use `flow_session`
with `action:"sheets"`. Check `pendingCharacters` and `pendingVoices` separately.
The character sheet needs an identity even for an off-screen role. Each
`voiceStatus` row reports the owner, active character and a revision.
A local pin describes the last verified download. Recheck the live link before
a take. A new outfit with a different Flow character ID needs its own link.

## Synchronize one owner

Call `flow_session` with `action:"voice"`, the absolute `episode`, `spaceId`,
`owner`, the row's `revision` and a nested `voice` object.

1. Read the active character with `{"operation":"inspect"}`. To inspect the
   custom voice library instead, include `voiceName`. Use the latter for a
   voice-only role or to find an existing voice for a new variant. Inspect
   the returned voice name, sample dialogue, style, language and audio ID.
2. To download the linked voice, set `operation:"sync"` with the inspected
   `voiceName`, `flowAudioId`, `audioSha256`, two-letter `language` and
   `rights:true`. For a variant use `operation:"attach"` with those same fields
   and `confirmAttach:true` to link the original voice. Never approximate a
   returning voice by generating another voice with its preset.
3. For an authorized new sample use `operation:"create"`, a unique
   `requestId` starting with `voice-`, a supported `preset`, unique
   `voiceName`, `direction`, `sampleText` (up to 120 characters), `language`,
   `rights:true` and `confirmCreate:true`. Review the delivery and exact sample
   in the character's language before creating it. Creation includes saving,
   linking where applicable and local sync. Only pass `confirmReplace:true`
   when authorized to replace an existing voice. If a save is uncertain, inspect
   the named voice first. Never resubmit automatically or buy credits.
4. Check the returned status, refresh warnings and `sheets` again. Listen to
   the sample on the storyboard cast card. Resolve any missing link or stale
   file. Keep existing episode pins unless explicitly updating that episode.
5. Use Ingredients for spoken shots. Check `diff.voiceLinks` against every
   speaker. Visible actors use their registered Character. Others use a voice
   mention only. An optional `voiceDirections` entry per speaker adjusts
   delivery and must match the pin hash. Never substitute text for a reference.
   Check the generated take for the correct voice, words, timing and lip sync.
