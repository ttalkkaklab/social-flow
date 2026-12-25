# Character samples on Google Flow channels

A channel with a project binding in `.work/google-flow/session.json` uses only
Google Flow for character samples, including voice-only roles, new voices and
retakes. Keep the chosen video route. Do not synthesize a sample elsewhere,
extract dialogue from footage or dub the episode. Leave separate speech at
`none`. Do not change an established voice without the user's instruction.

## Register sheets outside production episodes

For channel sheet registration, use a dedicated registration board under the
bound channel. List each target owner exactly once in its `cast.json` and
match the storyboard character IDs and `voiceOnly` flags. Include owners who
have no production role yet. Pass the registration episode's absolute path
to `flow_session`. Check that `sheets` returns a `voiceStatus` row and revision
for each owner. Resolve missing rows before syncing. Sync and attach also write
the selected episode's voice pins, so keep production episodes out of this step.

## Match an existing sheet at registration

Keep the original sample and its selection record. Inspect the live linked voice
and the custom library before creating anything. Compare the actual Flow preview
with the original, preferably on the same line. Listen for timbre, pitch, pacing
and pronunciation. A matching name or preset alone cannot establish a match.
If no preview matches closely enough, leave the voice pending and retain the
current sample. Creation saves and pins immediately. Review a candidate before
replacing an established sample. Use the verified ID and digest with `attach`
or `sync`. Play the downloaded WAV from the sheet and verify its digest.

When the user keeps the original voice, leave the owner without a Flow pin.
Save the sheet's selected sample on the cast entry as `voiceReference` with its
`path`, `sha256` and `tts`. Other video models then use that sample. Flow takes
still need the linked Flow voice.

For future episodes, give GenAI that exact WAV as its voice reference and use
its linked audio ID in Flow, including variants. Verify each episode pin and
listen to the generated dialogue. Preserve previous episode pins.

## Before a voice request

Use the bound Ego Lite profile, Korean desktop UI and an empty dedicated space.
Register the entire non-voice-only episode cast first. Use `flow_session`
with `action:"sheets"`. Check `pendingCharacters` and `pendingVoices` separately.
The character sheet needs an identity even for an off-screen role. Each
`voiceStatus` row reports the owner, active character and a revision.
A local pin describes the last verified download. Recheck the live link before
a take. A new outfit with a different Flow character ID needs its own link.
An unsettled take in another episode or space does not block this work.
`voice_pending_request` means a take is still rendering with a different voice
on the same character, or an old request for this owner has no signed copy.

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
   speaker. Visible actors use their registered Character. When reviewed
   shot images already show the sole on-screen speaker, Ingredients can use
   `voiceWithImages: true`. Verify `voiceLinks[].linkedActor` against the
   registered Character and use its linked voice once. Off-screen speakers
   use a voice mention only. An optional `voiceDirections` entry per speaker adjusts
   delivery and must match the pin hash. Never substitute text for a reference.
   Check the generated take for the correct voice, words, timing and lip sync.
