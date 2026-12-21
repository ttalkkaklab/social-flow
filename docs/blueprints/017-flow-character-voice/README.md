# Flow character voices

## Scope

Use the bound channel project as the source of character samples. The binding in
`.work/google-flow/session.json` defines the channel, independent of the video engine.
Do not change video routing. Leave unbound channels on the existing first-sample
policy. Block local casting, including selection and retries, for bound sheets.
Do not migrate by binding a project or reading an episode. Generate all lines in
the video soundtrack, with separate speech off.

## Proposed contract

1. Expose local per-speaker status and a revision in flow_session sheets. Resolve
   the active character by owner, face and turnaround. A variant needs its own
   verified link to the same voice. A voice-only role uses the voice library.
2. Add a voice action for explicit remote inspection, importing an existing voice,
   reusing one on a variant and creating a custom voice from a preset, performance,
   dialogue and language. Use the dedicated Ego Lite profile and project. Inspect
   before changing anything. Require explicit authorization for mutation and
   replacement. Never retry an ambiguous generation. Reopen the saved character.
3. Read the actual preview audio element after selection settles. Validate account,
   project, character, audio UUID, text, WAV type, length, decode and SHA-256.
   Never expose signed URLs or secrets. No arbitrary URL, path or audio input.
4. Under the channel lock, save immutable samples and audition provenance, update
   voice.wav, sample.txt, identity selection and an episode-specific pin. Preserve
   prior files. Use compare-and-swap and rollback on conflict. Keep a playable
   review control on the storyboard. Avoid rewriting unrelated boards.
5. For spoken units, require verified speaker pins in Ingredients, including
   narration and off-screen speakers. Attach visible characters with their voice
   links and select independent voice references for unseen speakers. Verify
   remote identity and attachment again before charging, bind proof to the
   manifest and receipt. Reject stale or missing evidence, ambiguous aliases,
   incompatible modes and directions-only approximations. Preserve historical
   recovery of already dispatched jobs. Do not infer lip sync or audio quality
   from a matching reference hash.

## Verification

Exercise real code with simulated browser responses and offline fixtures for
mixed cast, stale pins, retries, variants, wrong accounts, corrupt files and
editor drift. Verify existing previews in a separate read-only Ego Lite space.
No production edits, paid generation or uploads during development.

## Changes after independent Antigravity design review

The review found three critical failures and two high-risk paths. The revised contract follows.

- **Recovery.** Apply new voice gates only to new dispatches. Keep the original
  manifest and editor history contract for previously dispatched jobs. Refuse
  changes affecting a pending speaker, a live draft in the same space or a batch.
  Use immutable, digest-addressed sample paths. Never edit sibling episodes.
- **Transport.** A five-second WAV can exceed the driver's bounded stdout. Stage
  the original WAV in a private file. Return metadata only. Compare the hash
  computed at the preview with the staged bytes, decode before accepting and
  reject unsupported containers. Fail closed on a delayed previous preview.
- **Identity.** Keep the visual identity file and its hash stable. Use a separate
  Flow reference record on the sheet and in storyboard/flow-voices.json. Resolve
  this in the handoff and planning code as a reference only. Never register it
  as a callable standalone synthesis engine. Update the sheet mirrors only on
  verified import. Store prior versions and a recovery snapshot.
- **Cast.** Match owner, project, account, variant and audio UUID. Verify each
  speaking visible character on a separate page without navigating the draft.
  A non-visible speaker gets a typed audio mention and an active audio material,
  not an extra actor. Reject a mismatch, unsupported combination or lost chip.
  Validate voice history separately from image references.
- **Bypasses.** Resolve canonical sheet paths. Block non-Flow auditions and
  external speech attachments on bound channels. Rebinding invalidates old
  pins. Never use a file name, an old local selection or direction text alone
  as evidence of a synchronized voice.

The browser is a changing interface. Use a saved custom voice's actual audio
element and a fresh selection readback. A preview label can change before its
audio element. Stop on an unsupported UI or uncertain save. The audio ID binds
a reference, not the perceived identity of a generated performance.
