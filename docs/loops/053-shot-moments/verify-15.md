# Independent review 15

The verifier reran the five composition tests and lint on staged tree
28735967b0cda737eb7d61fe69ec101ba647f9dc. The isolated episode and
test gateway exposed a missed check on resolved dialogue.

- Requirements scored 35/40 (7, 10, 8, 10).
- Test integrity scored 28/30 (10, 8, 10).
- Quality scored 27/30 (9, 9, 9).

P0. After approval the gateway replaced a literal picture key inside
speech with a numbered label. It also collapsed double braces in speech.
Check the resolved request and preserve the original turn verbatim.

P1. The same camera command with an intervening adverb could introduce a
second camera. An explicit continuous arc could instead be mistaken for a
reverse cut. A non-English acting cue was lost without a warning. Keep turns
and their delivery together and report a direction the model cannot use.

The reviewer used an isolated fixture with a stub transport and no production
data or model generation.

ASTRA_LOOP_RESULT: score=90 verdict=FAIL p0=1 iter=15
