# Changes after review 1

The router matches dialogue in playback order and checks the transmitted camera
directions. A returning voice can repeat another actor's words. The shot projection
retains later arrivals and omits local captions from production fingerprints.
The patch handler protects shot identity. The router counts each shared call once
toward each of its original beats and shot IDs.

The new departure test covers three turns, two speakers, a deliberate cut, a
caption correction, the written edit and the sixth-attempt refusal. The silent
action test checks later arrivals and rejects contradictory shot directions.
See the targeted tests in `server/test/video-routing.test.mjs` and
`server/test/shot-composition.test.mjs`.
