# Troubleshooting

Start in the workspace that owns the episode. Keep the channel slug, episode slug and any request ID from the original operation. Those identify the existing work when you reconnect.

| Symptom | What to check |
| --- | --- |
| The skill appears, but its tools are missing | In Claude Code, open `/mcp` and inspect the social-flow connection. The marketplace install needs Node on the host's executable path. For a clone, point `--plugin-dir` at the repository root. In Codex, verify that the [server configuration](../codex.mcp.json) resolves `./server/dist/bundle.js` from the installed plugin directory. Check the [tool profile and disable rules](configuration.md#tool-visibility). |
| `project_setup_required` | Run `/social-flow:project-init status` with the selected workspace. Complete the listed choices with `project-init`. After moving a workspace, select the new directory. |
| A provider looks configured but the request fails | `capability_status` reports locally visible configuration. Check the selected operation, endpoint and model catalog in the same MCP session. Restart the server after changing its environment. |
| A publishing tool is missing or shows the wrong account | Check the credential directory and run `sns_account_check` with the same channel slug you passed to publish. Verify the live account and scopes before uploading. |
| `cast_required`, `cast_source_missing` or `character_panel_missing` | Inspect the episode's `storyboard/cast.json`. Restore the referenced identity and the visible character's face, front and back panels (make all four panels including `side` for new characters). Authorize any needed generation before resuming the board. |
| `character_sheet_incomplete` or `character_side_missing` | One or more visible cast sheets lack a `side` panel. Either generate `side` with `character_panel` (and refresh `flow-turnaround.png` on Flow-bound channels) or confirm continuing with the current views so `shot_image` records `acceptIncompleteSheets` for the episode. |
| The render needs more images or voice inputs than the model accepts | Inspect the named shot and its role-labelled references in the plan. Revise the inputs or explicitly change the model, then plan the scene again. |
| Google Flow is missing from the video catalog | Ask for [direct Google Flow](shot-production.md#google-flow) by name. Run `flow_prepare` with `inspect` before opening the editor. Keep a valid project model in the saved configuration. |
| Flow asks for a character who never appears in this shot | Registration covers the episode. A local `flow_prepare` inspection lists the required cast even after registration. In the bound project, check `flow_session` with `sheets`. Resolve any sheet problems and confirm `pendingCharacters` is empty. If the editor no longer shows a required tile, recheck the project and registration before continuing. [Registration steps](shot-production.md#google-flow) |
| Flow reports missing assets or a voice mismatch | Check the project and profile, the shot's `diff.registrations` and each speaker's local sample. Verify registrations even in Frames mode. Resolve pending voices with `flow_session voice` before drafting a spoken shot. |
| A Flow submission is uncertain | Use `flow_session` with `status` and `observe` on the original request. Keep its ID and credit limit. For a request submitted before the registration change, use `observe` and `download` with the original board and inputs. Recovery must match the submitted request. A new draft still needs the full cast registered. A local stop cannot cancel a remote job. |
| A downloaded clip does not play on the board | Check which take is selected. Review both picture and sound before [selecting the downloaded take](shot-production.md#check-the-take-against-the-edit). |
| The score or series history changed after a recut | Recheck the music against the new cut and preview the affected history again. Prior reviews apply to the earlier version. |
| A configured video adapter timed out | Ask for `video_status` with the episode and original request ID. Keep the receipt, provider job ID and output. If submission is uncertain, check the same job before starting another paid request. |
| A posted video still looks private | Inspect the existing platform ID and publish log. For YouTube, check the private upload and requested visibility. For TikTok, verify the private cover and change visibility on the same post. |

## Check a local installation

From the plugin checkout, these commands inspect setup options and workspace state. Supply the absolute path to your own content workspace.

```sh
node skills/_shared/project-settings.js options
node skills/_shared/project-settings.js status "$HOME/Videos/field-notes"
```

For an assembly problem, check that the host can run `ffmpeg -version`, `ffprobe -version` and `python3 --version`, and that Google Chrome is installed. Include the stage that failed and its error text in a bug report. For provider issues, include the model, operation and status. Remove account identifiers, private file paths, media and credential values you do not intend to share. [Reporting bugs](../CONTRIBUTING.md#reporting-bugs) · [Private security reports](../SECURITY.md)
