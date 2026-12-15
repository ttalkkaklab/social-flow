# Gemini Omni 1.2 Flash

Use this guide only for an explicit `gemini-omni` selection. Check the installation's media policy first.
The adapter submits to the [Gemini Interactions API](https://aistudio.google.com/docs/omni).

Choose a whole number of seconds from 3 to 15 at 24 fps. Use `16:9` or `9:16`.
Pick the operation before writing the scene.

- `text` takes a written scene without pictures for channel assets only. Episode plans require the storyboard opening.
- `image` starts on the supplied picture. With an end picture, describe the motion between both frames and stay within 10 seconds.
- `reference` takes up to six pictures including the opening guide. Identify each picture by its position and role. Describe where each person starts. A guide cannot lock the first or last frame.

Start with the framing and action. Describe the changes of view in order, using visible movement as the cue.
For a continuous take, say where the camera travels and where it stops. Write sound and room tone explicitly.
Keep music out of the clip. Ask for no speech in a silent scene.

> Start at counter height. Follow the cup as the barista slides it across the wood. Hold when it stops beside the customer’s hand. In one continuous shot, tilt up to her face. The customer says softly, “Is this mine?” The barista stays quiet. We hear the ceramic slide and a distant fan. No music.

Omni always generates sound and cannot take a pinned voice sample. Only use `videoDirection.dialogueVoice: "model_generated"`
when the user accepts a generated voice. Keep `speech.engine` at `none`. Give each line a speaker, the exact words
and delivery. Distinguish on-camera speech from an off-camera reply, narration and a private thought. Keep lips still
for narration and thoughts. Review the words, speaker, voice and mouth movement in the downloaded clip.
A changed line requires a new video take.
