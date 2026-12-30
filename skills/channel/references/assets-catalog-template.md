# assets catalog

Only channel-shared assets reused in two or more episodes go in here.
Single-episode artifacts (an episode's BGM, scene PNGs, TTS) go in the topic
directory's `.work/`.

produce and storyboard turn kind+id into a path with
`skills/channel/references/resolve-asset.py`. path is relative to `assets/`.

Well-known files are found even without a row in the table below.

- logo / master → `branding/<slug>-logo-master-1024.png`
- intro / master·stinger·lockup·sonic → `intro/<slug>-intro-*.mp4` · `-lockup.png` · `-sonic-logo.wav`
- outro / default (or youtube·instagram) → `outro/default.mp4` · `outro/<platform>.mp4`
- bgm / default → `audio/bgm/default.wav`
  — a bgm row's note says where the file came from: generator and plan (`lyria-clip`,
  `suno-sound Pro`, `mlx`), the prompt or seed, and the date. Fully AI-generated audio is not
  eligible for Content ID (YouTube, 2025-07) and a Suno file's commercial rights follow the plan
  it was made on, so the note is what answers a claim or a rights question later.
  `resolve-asset.py --ensure <channel dir> bgm <id> audio/bgm/<id>.wav "<note>"` writes it.
- sfx / `<id>` → `audio/sfx/<id>.wav`
- character / `<id>` → `characters/<id>/`
  — inside it: `identity.md` (the canonical description), `face.png` (face close-up),
  `body.png` (headless front mannequin, build and wardrobe — `character-identity.md`),
  `side.png` (matching headless side mannequin), `back.png` (matching headless rear mannequin —
  required), `panels.json` (registers the face, front, side and back slots — `character-panels.md`).
  A still takes the registered face, front and back for one character, and each face then each front
  for two, as separate files. A video call builds one sheet per character from the registered panels
  (`video-model-selection.md` §The character panels).
  `voice.wav` is the character's fixed voice sample — 5–10 s of speech in the character's
  register, cut from the voice `identity.md` pins, no music or effects. produce hands it to
  `seedance_reference` as reference audio on cuts the model voices, so the model-voiced lane
  and the TTS lane sound like the same person. Auditions stay in `voice-auditions/`; only the
  confirmed take becomes `voice.wav`
- voice / `<id>` → `characters/<id>/voice.wav`
- still / `<id>` → `stills/<id>`

A row goes up only after the file exists. `resolve-asset.py --ensure` does that job.

| kind | id | path | note |
|---|---|---|---|
