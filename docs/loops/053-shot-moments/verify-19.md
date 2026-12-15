# Independent review 19

The reviewer tested the staged tree
cba0699375de274bf0f7f988b5fac416f2ad168c with disposable data and a local
capture adapter. Exact 14 seconds worked, 14.01 seconds failed and all four
delivery modes kept their assigned speakers. Missing, changed and duplicate
pictures stopped dispatch. Caption edits left approval in place.

- Requirements scored 37/40 (7, 10, 10, 10).
- Test integrity scored 29/30 (10, 9, 10).
- Quality scored 28/30 (9, 10, 9).

P0. Two different camera sources were possible without a verb that
announced the edit. A call that named camera two and returned to camera
one reached the test adapter. Naming the second camera in an intermediate
picture also passed. Treat those explicit sources as separate setups
while keeping a camera that a character carries in the shot.

The reviewer checked the supplied boards and ran five composition tests
and the skill lint. No external calls or production media were involved.

ASTRA_LOOP_RESULT: score=94 verdict=FAIL p0=1 iter=19
