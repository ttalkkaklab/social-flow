# Action review in the local plugin

The storyboard, prompt, generation and review skills share the same direction rules. The policy in `skills/storyboard/references/action-policy.js` checks managed video requests and Flow manifests. It recognizes declared action, known substitutions and action cues on versioned boards. Enrolled episodes require signed coverage of all scenes. Ordinary scenes outside enrolled productions can proceed without a signing host. Text detection can miss unmarked action. Direct calls outside managed routing do not inherit this check.

## Author the performance before sending it

Use [the action writing guide](../../../skills/storyboard/references/action-direction.md#write-the-performance-before-the-prompt) to describe each event once. The shot owns the ordered moments. Each optional `actionCue` can carry a visible response and a consequence into the next moment. A cue suppresses the automatic speed instruction for that shot. The draft still supplies camera, sound, exact lines and any approved summary or closing state missing from the moments.

A separate Claude Opus 5.5 session reviewed the design and then the implementation. The following cases explain the decisions in the local compiler.

| Counterexample | Behavior |
| --- | --- |
| A six-second shot becomes twelve seconds. The old onsets still fit. | Compare the rehearsed duration on the first cue with the shot length. Check the requested Flow length separately, allowing edit handles and rounding. |
| A 5.5-second performance needs a six-second request. | Keep the original action onsets. Do not stretch them to the rounded length. |
| The opening image already contains the cast. | Keep intermediate pictures local when the user asks for Start alone. Preserve each moment in the text. |
| A quoted line or sign contains a time range. | Check the surrounding direction for a second timeline. Preserve the quoted text. |
| An older request finishes after an upgrade. | Only observation and download may reconstruct the old wording, and only when its manifest matches the recorded request. |

Flow receives approximate action onsets when the writer supplies a complete sequence. The compiler never derives them from picture positions or editorial reading windows. A model can still mistime an action. The duplicate check recognizes repeated wording and common time ranges. It cannot reliably identify paraphrases or decide whether a performance looks convincing. Review those choices in the draft and in playback.

## Inspect and verify

Run `action_inspect` with the absolute episode directory and optionally a scene number or saved plan ID. Read the issues and request digest. For Flow use the action report returned by the session diff. A clean local draft does not authorize payment. Use `action_review` with the corresponding stage to verify existing records. The tools cannot create approvals.

The operator runs `node tools/action-authority.mjs OPERATION EPISODE` with authenticated JSON on standard input. Set `SOCIAL_FLOW_ACTION_AUTHORITY` to a directory outside the episode with the Ed25519 public key in `public.pem`. Without an override the plugin looks for a provisioned public key under `~/.local/state/social-flow-installed/action-authority`. Give the plugin read access to records and revocations and exclusive slot creation in the attempts directory. Only the separate trusted host receives `SOCIAL_FLOW_REVIEW_HOST` with `private.pem`. The host must authenticate the producer, reviewer identities and their independence. Never put the private key in the plugin or episode.

Run `init` once with fresh authority and host directories to create a key pair. Existing keys cannot be replaced. Use `intent` for the approved source, then `assign`, `seal` and `issue` for each independent reading. Seal the observed action, result and eight review dimensions before comparison. The issuer rejects edits to those observations. Use `revoke` with the signed body digest to invalidate a record. See `server/test/action-policy.test.mjs` for the record schema and a temporary key fixture. The fixture never authorizes production. Changed board bytes invalidate the records.

## Limits

The issuer is an operator utility. It does not provision a review service, identify readers or observe a real player. API approvals cover the managed plan and dollar reservation. They do not attest to every provider's internal transformation. For Flow, issue the prompt proof after draft readback. Use currency `FlowCredits`, per-attempt ceiling, exact credits, project and the draft readback digest. The channel lock serializes local writers. The driver compares the visible editor, account, project, settings, ordered chips, gallery, focus and price at activation in one browser task. It cannot lock other Google clients or attest to hidden remote state. Reconcile an ambiguous submission before any further attempt. Local selection and assembly check retained media. Release verification covers supported local uploads, not arbitrary remote URLs.
