# Retired voice conversion lane

The ElevenLabs v4-only policy removes `voice_lock_apply` and the older v2
speech-to-speech model from the public tool list. Do not call voice conversion
or send an older model ID as a fallback. Existing converted recordings may still
be reused with their original provenance; this does not authorize regeneration.

For a new or revised episode line, put the exact words and delivery in the video request
and select a new take with native sound. Keep the separate speech engine at `none`.
Use [Flow voice sync](../../_shared/flow-voice.md) for samples on bound channels.
Elsewhere the first ElevenLabs `eleven_v4` audition supplies a timbre reference. Keep that sample separate from the performed dialogue.
See [character setup](../../channel/SKILL.md) and [line corrections](../../edit-speech/SKILL.md).
