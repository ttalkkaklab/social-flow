# Independent review of focus readability

Antigravity CLI reviewed the inline design in a separate session on 2026-12-22.
Session `3194a233-8041-4c47-9f0e-3fec88942e9e` received the proposal and a second draft.
It did not run production tools or inspect episode media.

The first verdict was **HOLD**. The revised design passed at **94/100 with zero P0 findings**.

| Finding | Change to the proposal |
| --- | --- |
| P0. New optical wording can invalidate a signed Flow request or duplicate its depth sentence. | Keep the prior compiler for exact manifest recovery. Replace known wording outside literal text for new jobs. |
| P0. One focus value for a whole shot can erase the landing of a rack. | Use the existing cue and separate guide targets. Preserve a multi-plane landing in still and motion instructions. |
| P1. A new target rule could block unrelated edits on old boards. Scene direction can leak between shots. | Validate changes and generation, keep historical labels readable and scope direction per shot. |
| P1. A plan could be mistaken for proof of what survived in the take. | Map targets to measured distances. Bind playback observations to the selected file, moment and direction. |

The reviewer also recommended preserving optional reasons outside prompt optics
and limiting automatic replacements to known compiler sentences. Both are part
of the implementation. The score describes the design review alone.

## Implementation review

Antigravity reviewed the source diff and selected tests in the same separate session.
The first pass scored 68/100 with two P0 and two P1 findings. The reviewer checked
the corrected excerpts and closed all four findings at **96/100, PASS, zero P0**.

| Finding | Verified response |
| --- | --- |
| A previous focus sentence can survive a change of subject or depth mode. | Recognize each complete compiler form outside quotations. A conflicting custom instruction blocks dispatch. Replay uses the signed compiler and guide basis. |
| Rack focus can start on the wrong subject or check the opening at the landing. | Resolve the opening and landing separately. Read endpoint guides without moment IDs, support multiple landing targets and match measured subject IDs. |
| Ambiguous words can reject real objects. The spatial prompt could omit a bad target. | Require explicit framing context for ambiguous size terms and validate spatial prompts. |
| Opening IDs can carry into unmarked poses. A changed landing can reuse an old picture. | Restrict the positional binding to the opening, check the measured order and include inherited rack targets in the picture basis. |

Two minor follow-ups covered honorifics with periods and the Korean name for
a sculpted bust. Local tests also check that the verb in “face each other”
does not imply an expression. These checks cover planning and prompt output.
The production takes did not change.

## Pull request review

A separate reviewer tested two additional timing cases. A single opening
detail could replace the ongoing action band, and a focus change could land
before the end of the camera move. The video now keeps the shot's sustained
targets and labels any opening detail separately. The camera reviewer, prompt
compiler and playback check share the same cue and receiving moment.
