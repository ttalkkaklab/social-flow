I've read the design, the action guide, and the rehearsal, compiler, resolver and routing code. Drafting the design now.

# Attribute-driven staged action prompts — design

The LLM picks a small set of typed attributes for each action exchange. A deterministic resolver turns them into requirements. The LLM then writes all the prose the provider will receive, and the compiler only checks it and puts it in order. **The physics heuristics from the H3 research are unmeasured. They produce `warn` findings and advice, never guarantees.**

## 1. Taxonomy: facets on top of `actionKind`

A single 12-value enum breaks on a real case. Take a giant's polearm sweep that is dodged and then countered with a jumping kick inside a crowd: that one beat would need five labels. So the 12 research types become values of separate facets. These sit next to the existing 7-value `actionKind` (`directed…stillness`), which already drives `classifyMomentNeeds`, H3 contact selection and `useIntervals`.

| Research type | Where it lives |
|---|---|
| unarmed, sword, polearm, kick, projectile, magic, vehicle | `means`: `hand\|blade\|polearm\|foot\|projectile\|magic\|vehicle` |
| dodge-counter, rush/chase, jump/aerial | `pattern`: `strike\|counter\|rush\|aerial` (dodge-counter is two exchanges, a miss then a counter) |
| giant | `scale: giant`, checked against the sheets' `heightCm` |
| group | the existing `actionKind: ensemble` plus `bystanders`/`extras` |

## 2. Schema (one new optional scene field)

The attributes are keyed by the existing `pictureBeats[].action.exchange`. This adds no new IDs and leaves the strict `momentSchema` unchanged.

```json
"videoDirection": {"actionExchanges": [
 {"exchange":"x1","kind":"noncontact","means":"polearm","pattern":"strike","scale":"giant",
  "outcome":"miss","initiator":"ogre","target":"jinsu","instrument":"ogre-spear",
  "tempo":["load","drive","brake"],"carry":["ogre:overbalanced"],
  "evidence":{"clearance":"the blade passes a hand's width over Jinsu's back"},
  "waive":[]},
 {"exchange":"x2","kind":"directed","means":"foot","pattern":"aerial","answers":"x1","outcome":"hit",
  "initiator":"jinsu","target":"ogre","tempo":["load","drive","brake"],"carry":["ogre:kneeling"],"evidence":{}}]}
```

`kind` overrides the scene's kind for that one exchange, the same way the per-beat kind works in `action_rehearse`. `tempo` reuses the rhythm vocabulary, and `carry` reuses the `key:value` form of `tracks`.

## 3. Progressive resolution: who does what

1. **The LLM chooses the attributes** in `story_scene`. The resolver validates the enums, checks `initiator`/`target` against the cast and `instrument` against the prop sheet, and checks that `answers` points to an earlier exchange.
2. **The resolver lists requirements.** This is a pure table lookup keyed by (phase, outcome, means, pattern, scale), and it returns slots, not sentences:
   - **start:** support, load, path past a landmark.
   - **change:** depends on outcome — `contact` for hit/block/deflect, `clearance` for miss, `grip` for grip/throw, `touchdown` for land.
   - **reaction:** recoil or absorb, the carried state, and a sound source.
   - **Facets add:** kicker's support foot (foot), two hands and reach (polearm), visible source and arrival (magic, projectile), wheel or hoof on the ground plus a passing landmark (vehicle), takeoff/apex/absorbed landing (aerial), delayed settle plus a scale landmark (giant), who notices first and who waits (ensemble).
   - These map onto the existing `VisualNeed` values and `coaching` lines. When attributes are present, `classifyMomentNeeds` reads them instead of its regexes.
   - `shot_composition_preview` returns them as `actionRequirements` per moment, with suggested `cameraSize`. For example, `clearance` with `giant` suggests ws/fs, and `foot` suggests fs or wider.
3. **The LLM writes the performance** into the existing `visible`, `actionCue.response/consequence` and `shot_prompt.sound`. It then quotes each slot's phrase in `evidence`. It also picks the shot length from a range the resolver computes as about 1–1.3 s per drive beat; this example comes out around 6 s.
4. **The compiler checks.** It confirms each quoted phrase appears (`containsDirection`) in the moments bound to that phase. It reports `action_slot_missing`, `action_sound_on_miss` and `action_framing_need` (via `directing-resolver`) as `warn`s. `orderedStates` and `actionDraftIssue` stay exactly as they are, so nothing is injected and `action_repeated` and `preserveAction` still hold.
5. **The route profile** (`technique()`, `pictureInputs`) decides which change stills are needed within H3's nine untimed slots, then `actionDirection` shows the requirements as unsigned advice.

The compiler never writes text that reaches the provider. The LLM owns every word, the duration and any split.

## 4. Provider boundaries and named conflicts

- **Tempo vs. the 2026-12-17 directive:** tempo reaches the model only through the LLM's prose and the total duration. It never becomes a timestamp or `atSeconds`.
- **No-crop vs. cropped micro-dolly guides:** inside a bound exchange the staged action rule wins. Each required change gets a still drawn at its planned `cameraSize`. Cropped micro guides stay for camera "breathing" outside exchanges.
- **Group vs. HappyWan's one-attacker rule:** on `wan`, more than one active initiator in a call raises `action_route_split`. Restructuring the shots is the director's call; the compiler never splits.
- **Channel routing:** attributes never select an engine or model. Isekai Minimap stays on GenAI H3 with native speech and scene sound.
- **Sound:** sound is native audio only. A `miss` outcome forbids impact sounds in the prose.

## 5. Overrides, migration, invalidation

- **Overrides:** `waive:[{slot,reason}]` covers deliberate occlusion, comic cutaways and authored restraint. `actionPace: authored` and `stillness` suppress the tempo-length advice.
- **Migration:** the field is optional and adds no board marker. A missing `actionExchanges` means today's behaviour, including the regex fallback. Promoting it to required on new boards should wait for evidence.
- **Invalidation (traced):** the plan id is a hash of the body before `promptGuidance` is added (`video-routing.ts:604`, `:3120`). The moment-picture basis hashes `visible`, `beatKey` and `referenceUse` (`shot-image-basis.ts:70-75`).
  - So changing only the attributes stales neither the plan nor any picture. It raises `warn`s until the prose changes, and the prose change then stales the compiled prompt and the matching moment picture.
  - I did not trace whether `sceneRuleWords` reads `videoDirection`. If it does, picture staleness could also follow attribute edits.

## 6. Tests (existing one-file-per-module layout)

- New module `server/src/action-spec.ts` → `server/test/action-spec.test.mjs`:
  - the outcome → change-slot branches;
  - a facet that adds a slot;
  - a missing quoted phrase gives `action_slot_missing`;
  - a waiver suppresses it;
  - a bad `answers` reference is rejected.
- `directing-resolver.test.mjs`: `means: foot` yields `footwork` even when the prose never says "kick".
- `video-routing.test.mjs`: an attribute-only change leaves the plan id unchanged (no re-submission).
- `action-rehearsal.test.mjs`: the per-exchange `kind` feeds the beat kind.
- All cases assert codes and fields, not prose.

## 7. Weaknesses

- Quoted-phrase checks prove the words are there, not the meaning. An LLM can pick attributes that sound right and are wrong.
- The slot table could make performances uniform, with every hit getting a wind-up. Waivers help, but the defaults will pull that way.
- `kind` now exists at both scene and exchange level, which can confuse authors.
- Warn-only staleness can leave a board whose attributes contradict its prose.
- Nothing here measures whether H3 or any other model follows the slots. Only the paired, separately authorized comparison in 016 §6 can show that.
