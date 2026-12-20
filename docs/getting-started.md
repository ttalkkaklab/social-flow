# Getting started

Choose Claude Code or [Codex CLI](#use-codex-cli) for this walkthrough. You will create a channel called `field-notes`. You will finish with a local channel profile and a short synopsis. You can leave publishing accounts disconnected.

## Install and check the connection

Install Node.js 20 or later and your preferred host. For writing, directing and drafting prompts, the host needs to start fresh subagents. [Authoring roles](../skills/_shared/production-workflow.md#episode-authoring-handoffs)

For Claude Code, start here. From a terminal, add the marketplace and install the plugin. The plugin ships with its MCP server already built.

```sh
node --version
claude plugin marketplace add ttalkkaklab/social-flow
claude plugin install social-flow@social-flow
```

Create a workspace for your content. You can also use an existing project folder.

```sh
mkdir -p ~/Videos/field-notes
cd ~/Videos/field-notes
claude
```

In the new Claude Code session, enter `/mcp` and look for the connected **social-flow** server. Ask “Show the available project setup options using project_manage.” This reads the bundled options without creating project files. If skills appear but the tool is unavailable, check the connection before starting setup. [Troubleshooting](troubleshooting.md)

## Set up the channel

In the same session, run the following skill. Give it your chosen workspace path when prompted.

```text
/social-flow:project-init init ~/Videos/field-notes
```

Use `field-notes` as the channel slug. For this example, choose an English-language explainer in portrait format (`shorts-9x16`). The assistant asks which models you can use, how the channel should look and how many shots should use generated video. Choose no new music for this example and set separate speech to `none` for native video audio. For Google Flow, keep a supported project video choice and request the [direct Flow workflow](shot-production.md#google-flow) separately. Choose **connect later** for publishing accounts you want to add later. [Configuration and costs](configuration.md)

When setup finishes, look for `.social-flow/models.json` and `data/field-notes/profile.md`. The former holds workspace choices. The profile describes the channel's audience, tone and recurring cast. Use the following command to check for missing settings. Wait for `ready` before starting an episode.

```text
/social-flow:project-init status ~/Videos/field-notes
```

## Request a first synopsis

Tell the assistant what the audience should learn and which artifact you want.

> /social-flow:story field-notes window-light — Draft a synopsis for a short called “Window Light.” Show a potter moving a cup from direct sunlight into diffuse window light so the viewer can see the glaze. Write in English and stop at the synopsis.

Read the proposed opening, what changes on screen and the final shot that proves the point. The synopsis can be revised before you request a storyboard. To continue with the same episode, follow [Making an episode](making-an-episode.md).

## Use Codex CLI

Use Node.js 20 or later. Add the marketplace, install the plugin and start in your content folder.

```sh
codex plugin marketplace add ttalkkaklab/social-flow
codex plugin add social-flow@social-flow
mkdir -p ~/Videos/field-notes
cd ~/Videos/field-notes
codex
```

In the new session, try these requests one at a time. The slash commands above use Claude Code's syntax.

> Use Social Flow's project_manage with action options. Show me the available formats and stop.

Expect `shorts-9x16` and `youtube-long-16x9`. Then set up the workspace.

> Set up ~/Videos/field-notes as my Social Flow workspace for the channel field-notes. Make English portrait explainers with native video audio and no new music. Leave accounts disconnected, ask for the remaining choices and show me the status.

When the project is ready, [request the first synopsis](#request-a-first-synopsis) in your own words. If Codex loads the skills but cannot find the tool, check the MCP connection and bundle path in the [Codex manifest](../codex.mcp.json).

## Update an existing installation

The GitHub marketplace above tracks the `main` branch of `ttalkkaklab/social-flow`. If you registered a local folder or pinned a Git revision, that source stays in use. Check the source with `claude plugin marketplace list` or `codex plugin marketplace list`.

**Claude Code**

For [automatic updates](https://code.claude.com/docs/en/plugins/install#keep-plugins-updated), open `/plugin`, go to **Marketplaces**, select **social-flow** and enable **Auto-update**. Claude Code leaves this off by default for third-party marketplaces. Run `/reload-plugins` to load a downloaded update in an open session.

To update manually, refresh the listing and then update the installed plugin.

```sh
claude plugin marketplace update social-flow
claude plugin update social-flow@social-flow
claude plugin list
```

**Codex CLI**

Refresh the [Git marketplace](https://developers.openai.com/plugins/build/plugins#add-a-marketplace-from-the-cli), install the release and check the installed version.

```sh
codex plugin marketplace upgrade social-flow
codex plugin add social-flow@social-flow
codex plugin list --marketplace social-flow
```

Restart the host in your existing content folder and repeat the `project_manage` options check. Your channel and episodes stay in that folder. If the host still shows old tools, check whether a separate MCP entry still points to an older copy of `server/dist/bundle.js`. [Troubleshooting](troubleshooting.md)

## Use a local checkout

To try a change from a clone, start Claude Code **in your content workspace** and pass the absolute path to the plugin checkout.

```sh
mkdir -p ~/src ~/Videos/field-notes
git clone https://github.com/ttalkkaklab/social-flow.git ~/src/social-flow
cd ~/Videos/field-notes
claude --plugin-dir "$HOME/src/social-flow"
```

Build the server when you edit its TypeScript sources. The repository also contains manifests for other hosts and describes their setup separately. [Contributing](../CONTRIBUTING.md) · [Host installation options](../README.md#install)
