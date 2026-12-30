# Showing that time has passed

For the take check, the join, and anyone planning a retake or a card.

A viewer reads time from what changed in the picture, or from words. An edit marks a break and never says how long it was. With the same shirt on both sides, nobody read "days later" across a 24-frame dissolve or a 12/6/12 black.

Let the picture say that time has moved. A line says how much, and only to people who listen: with the sound off, the jump still has to read.

## Choose the sign by how much time went by

| Gone by | Show | How first viewers read it* |
|---|---|---|
| hours, the same day | one held framing while the light goes and a lamp comes on, or a thing used up: an empty bowl, a short candle | light and lamp: 15 of 15, sure |
| the next day | the same framing dark, then light | 15 of 15, not sure |
| some days | clearly different clothes, other light or weather, and a new action, all in the first picture | 6 of 6, not sure; new action and light in the same clothes, 0 of 9; same print in another colour under the same light, 1 of 3 |
| the same thing day after day | one framing, and something different every day: clothes, weather, a thing that counts up (one more pebble on the step), a wound that heals | clothes: 3 of 3, guessing; several of these together, in written picture plans, 22 of 24; light alone read as one night, 0 of 6 |
| weeks, a season | an earlier framing again, with other weather and one thing worn, grown or finished | film practice, not tested |
| years | age and hair, a new place, and one thing the viewer already knows | 9 of 9 after the whole clip, not sure; at the cut they knew only that it was elsewhere |
| a memory | place, light and clothes together; go in and come back on the same gesture or object | 4 of 4; nobody knew how long ago |
| an exact amount | a spoken line or a card | card: 9 of 9, sure; pictures alone, nobody |

\* AI readers looking at stills from our own films, most of them without sound. No people were tested.

- Put the sign in the first second after the jump, counted from where the picture is clear. A slow fade in can hide it. A line two seconds later repairs a misreading that has already happened.
- Change at least two things people notice, and let one of them be the action. Tidying up after the last scene reads as the same evening. A shirt that only changes colour looks like a mistake. A shadow that moved passes unseen.
- Look at everyone who is in both pictures. A person still in the same dress made viewers hesitate, even those who read the jump right.
- Keep everything else the same on both sides of a day. A floor, a lamp or a shirt that changes by accident reads as a mistake, and later as noise that hides the real sign.
- Music or room sound that runs on across the jump smooths it over. Change it or stop it there.

## A card

A card stands on a ground of its own, never over a picture, and only when the user asked for one or agrees. A user who asks to see that time has passed has asked for one when no take can show it. Two seconds for up to four syllables, three for up to seven. Let the old room sound run out under it (`tail`) or the new one begin (`lead`): complete silence sounds like a fault unless the board wants it. Cut to a card, or go in and out through a short black when its ground is dark. Write a small HTML page and shoot it at the film's size and frame rate:

```bash
CAP_W=1280 CAP_H=720 bash "${CLAUDE_PLUGIN_ROOT}/skills/produce/references/capture-frames.sh" file:///ABS/card.html /ABS/card.png
ffmpeg -loop 1 -framerate 24 -i /ABS/card.png -t 3 -pix_fmt yuv420p /ABS/card.mp4
```

The card has no sound. When the takes beside it have none to spare, lay three seconds without a voice from one of them under it: put `-ss 4.2 -i /ABS/take.mp4 -map 0:v -map 1:a` before `-t 3`.

## Clothes on Google Flow

A registered character pulls the clothes on its sheet back in. Give the new garment its own prop picture and send it with every image and video of that day; `storyImages` drops it. In one shot the dress turned into the sheet's red T-shirt without that picture and stayed in both takes that had it. Leave the portrait and the sheet alone: a changed portrait drops the finished takes out of selection.

## Check the take

Lay the first second of the new scene beside the last picture of the scene before it. Coming back from a memory, lay it beside the last picture before the memory. Is the sign there? Is everything that should stay the same still the same? If not, use another take, retake it inside the user's approval, or say which sign is missing.

Change someone's clothes in every shot of that day or in none. One blue shirt between two white ones reads as a mistake.
