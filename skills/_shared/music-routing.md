# Music generation and cue ownership

Use connected ACE Music for every new song, instrumental, score or musical audience effect. If it is unavailable leave the request pending. Before drafting lyrics read ACE's `get_skill` with `name:"lyrics"`.

1. Read `story_music` and follow `intentTrace` across the cut. Use `shot.feel` and `shot.info` to choose one musical action per change in the viewer's expectations. Group sustained music into one span. Do not restart on each shot.
2. Pass the episode directory, `scope:"storyboard"`, cue name as `assetId`, stable request ID and `turns` to `music_plan`. Each turn gives spanId, shotId, shot-relative atSeconds and the English musical action. Specify statement, replay or variation in the first turn's use. Keep actor names, story details and dialogue local. Edit the cue's direction instead of appending a prompt. Once the takes are joined, pass the watched film's receipt as `film`: the seconds in the brief, `lengths` and the anchor check then come from that cut instead of the card lengths. `lengths.minimumSeconds` is a floor, so ask ACE for more.
3. Check preview alongside the passage. Repeat the same inputs with confirm equal to review. Send only a fresh ready prompt within the authorized budget. A sung cue returns `lyrics` and `instrumental: false`: send the lyrics as the song's words and never inside the prompt. A blocked response explains what to correct. Reuse keeps the existing recording. A planned audience effect uses its own effect ID or sfx name. A standalone song needs standalone scope outside the episode.
4. Attach the selected download with `story_music.cues[].recording` (songId, relative file, SHA-256). Include replacePassages.expectedBoardSha256 and an audition for every excerpt, including offset zero. With `film` named, an audition needs no `clock` and remembers the cut it was heard with. See [the production steps](../produce/SKILL.md) for the shot clock and selection fields. Compare against the dry cut. Treat timing as provisional until the rendered clock agrees. Audience effects use `storyboard_apply.sfxEntries[id].recording`. Keep performed dialogue and physical sounds in the native take.

## Historical recordings

The catalog retains older adapter contracts. Inspect or recover existing receipts with `music_status`. Previously completed outputs remain readable.
