#!/usr/bin/env node
import { readOpeningReviewSummary } from './opening-review.js';
import { isManagedMusicCall } from './music-registry.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ErrorCode, ListToolsRequestSchema, McpError } from '@modelcontextprotocol/sdk/types.js';
import { config, disabledToolPatterns, disabledToolsFile, listChannelDirs } from './config.js';
import { describeToolGate, resolveToolGate, warnUnknownPatterns } from './tool-gate.js';
import { isToolVisible, resolveToolProfile } from './tool-profiles.js';
import { SERVER_INSTRUCTIONS, SNS_PLATFORM_BY_TOOL, TOOLS } from './tools.js';
import { measureProductionCall } from './production-metrics.js';
import { ROUTES } from './handlers.js';
import { manageWorkflow } from './production-workflow.js';
import { savedPaths } from './project.js';
import { isManagedImageCall } from './image-registry.js';
import { isManagedVideoCall } from './video-registry.js';
import { enabledPlatforms } from './sns-client.js';
import { episodePathArg, isBillableTool, meteredPrice, priceOf, recordUsage } from './usage-ledger.js';
import { readFileSync as readFinalRequest } from 'node:fs';
import { reviewFinalSpeech } from './tts-final-quality.js';
import { createPowerGuard } from './power-guard.js';
const powerGuard = createPowerGuard({
    onError: (err) => console.error('[social-flow] caffeinate guard unavailable:', err instanceof Error ? err.message : String(err)),
});
// The server version carried in the initialize response — the plugin release, same value as
// package.json's version and every plugin manifest in skill-lint.js's MANIFESTS (it checks that they agree).
// If the two drift, the version clients see stops matching the actual package, so bump this
// line together with package.json (the contract test checks that the two agree).
const server = new Server({ name: 'social-flow', version: '0.136.13' }, { capabilities: { tools: {} }, instructions: SERVER_INSTRUCTIONS });
// Per-platform publish tools are exposed only for platforms that have a credential file
// (default tokens ∪ channel directories) — this is evaluated per request, so adding a token
// file takes effect without a server restart. Every handler stays registered, so calling a
// hidden tool directly still returns an explicit "no token" error.
// On top of that, env (SOCIAL_FLOW_*) and <SNS_TOKEN_DIR>/disabled-tools.json turn
// individual tools off by name (trailing "*" covers a family) — also read per
// request, and CallTool refuses them too.
server.setRequestHandler(ListToolsRequestSchema, async () => {
    const enabled = new Set(enabledPlatforms());
    const jsonPatterns = disabledToolPatterns();
    const profile = resolveToolProfile(process.env);
    return {
        tools: TOOLS.filter((tool) => {
            const hardGate = resolveToolGate(tool.name, { jsonPatterns, jsonFile: disabledToolsFile });
            const platform = SNS_PLATFORM_BY_TOOL[tool.name];
            const snsAvailable = platform === undefined || enabled.has(platform);
            return isToolVisible(tool.name, { hardGate, snsAvailable, profile: profile.active, env: process.env });
        }),
    };
});
server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: given } = request.params;
    try {
        const args = savedPaths(given);
        const handler = ROUTES[name];
        // An unknown tool is a protocol error (-32602), not an execution failure (isError) —
        // the MCP two-layer error model: only failures of tools that exist become tool results
        if (!handler)
            throw new McpError(ErrorCode.InvalidParams, `Unknown tool: ${name}`);
        // A tool the operator turned off is refused even when called directly with a
        // stale tool list — hiding it from ListTools alone would not block the call.
        const gate = resolveToolGate(name, { jsonPatterns: disabledToolPatterns(), jsonFile: disabledToolsFile });
        if (!gate.enabled) {
            return {
                content: [
                    {
                        type: 'text',
                        text: `Tool "${name}" is turned off (${gate.reason}). ` +
                            'Clear the matching SOCIAL_FLOW_* env or remove its entry from disabled-tools.json to re-enable — no server restart needed for the JSON file.',
                    },
                ],
                isError: true,
            };
        }
        // Generation calls write themselves into the episode's ledger. The record is taken here,
        // at the one point every call passes through, so it does not depend on a skill remembering
        // to append a line after the fact (usage-ledger.ts explains where it lands and why).
        // A failed call is recorded too — a retry after a failure can still have been billed.
        const releasePower = powerGuard.acquire();
        try {
            if (isBillableTool(name) && !isManagedVideoCall(name, args) && !isManagedImageCall(name, args) && !isManagedMusicCall(name, args)) {
                const callArgs = (args ?? {});
                const startedAt = Date.now();
                let ok = false;
                let result;
                try {
                    result = await handler(callArgs);
                    ok = !result?.isError;
                    return result;
                }
                finally {
                    // ElevenLabs handlers attach the vendor-measured amount; it replaces the argument estimate.
                    const { key, quantity, note } = meteredPrice(priceOf(name, callArgs), result?.metered);
                    recordUsage(episodePathArg(callArgs), {
                        ts: new Date().toISOString(),
                        tool: name,
                        ok,
                        ms: Date.now() - startedAt,
                        key,
                        quantity,
                        ...(note ? { note } : {}),
                        detail: {
                            ...(typeof callArgs.requiredSeconds === 'number'
                                ? { requiredSeconds: callArgs.requiredSeconds }
                                : {}),
                            ...(typeof callArgs.model === 'string' ? { model: callArgs.model } : {}),
                            ...(typeof callArgs.resolution === 'string' ? { resolution: callArgs.resolution } : {}),
                            ...(typeof callArgs.durationSeconds === 'number'
                                ? { durationSeconds: callArgs.durationSeconds }
                                : {}),
                            ...(typeof callArgs.quality === 'string' ? { quality: callArgs.quality } : {}),
                            ...(typeof callArgs.filename === 'string' ? { filename: callArgs.filename } : {}),
                        },
                    });
                }
            }
            return await measureProductionCall(name, args ?? {}, () => handler(args ?? {}));
        }
        finally {
            releasePower();
        }
    }
    catch (error) {
        if (error instanceof McpError)
            throw error;
        const message = error instanceof Error ? error.message : String(error);
        return {
            content: [{ type: 'text', text: `Error executing tool "${name}": ${message}` }],
            isError: true,
        };
    }
});
server.onerror = (error) => {
    console.error('[social-flow MCP Error]', error);
};
const gracefulShutdown = async () => {
    console.error('Shutting down social-flow MCP server...');
    powerGuard.dispose();
    await server.close();
    process.exit(0);
};
process.once('SIGINT', gracefulShutdown);
process.once('SIGTERM', gracefulShutdown);
process.once('exit', () => powerGuard.dispose());
async function main() {
    if (process.argv[2] === '--opening-review-summary') {
        const board = process.argv[3];
        if (!board)
            throw new Error('Pass the storyboard directory or scenes.js to --opening-review-summary');
        console.log(JSON.stringify(readOpeningReviewSummary(board)));
        return;
    }
    if (process.argv[2] === '--workflow') {
        const request = savedPaths(JSON.parse(readFinalRequest(process.argv[3], 'utf8')));
        console.log(JSON.stringify(manageWorkflow(request), null, request.compact ? 0 : 2));
        return;
    }
    if (process.argv[2] === '--review-final') {
        const gate = resolveToolGate('tts_review_final', { jsonPatterns: disabledToolPatterns(), jsonFile: disabledToolsFile });
        if (!gate.enabled)
            throw new Error(`Final speech review is disabled: ${gate.reason}`);
        const result = await reviewFinalSpeech(savedPaths(JSON.parse(readFinalRequest(process.argv[3], 'utf8'))));
        console.log(JSON.stringify(result, null, 2));
        process.exitCode = result.success === true ? 0 : 1;
        return;
    }
    // Multi-reference image calls carry base64 (~4/3 of the source bytes). The SDK's
    // 10 MiB default closes stdin before these calls can reach the image adapter.
    const transport = new StdioServerTransport(process.stdin, process.stdout, {
        maxBufferSize: 128 * 1024 * 1024,
    });
    process.stdin.once('end', () => powerGuard.dispose());
    process.stdin.once('close', () => powerGuard.dispose());
    await server.connect(transport);
    // stdout is reserved for the MCP protocol — logs go to stderr only
    console.error('social-flow MCP server started');
    const snsEnabled = enabledPlatforms();
    const channelDirs = listChannelDirs();
    const jsonPatterns = disabledToolPatterns();
    const toolNames = TOOLS.map((tool) => tool.name);
    const profile = resolveToolProfile(process.env);
    if (profile.warning)
        console.error(`[social-flow] ${profile.warning}`);
    for (const warning of warnUnknownPatterns(toolNames)) {
        console.error(`[social-flow] ${warning}`);
    }
    console.error(`Credentials: serpapi key ${config.serpApiKey ? 'set' : 'MISSING (serp_* and sns_issue_scout tools will fail)'}, ` +
        `naver keys ${config.naverClientId && config.naverClientSecret ? 'set' : 'MISSING (naver_search will fail)'}, ` +
        `data.go.kr key ${config.dataGoKrApiKey ? 'set' : 'MISSING (datago_file_fetch/datago_api_call will fail — search/detail/download still work)'}, ` +
        `gemini key ${config.geminiApiKey ? 'set' : 'MISSING (Gemini speech, image and video tools will fail)'}, ` +
        `openai key ${config.openaiApiKey ? 'set' : 'MISSING (gpt_image_* image generation tools will fail — image_local_generate does not need it)'}, ` +
        `ark key ${config.arkApiKey ? 'set' : 'MISSING (seedance_* video generation tools will fail)'}, ` +
        `suno key ${config.sunoApiKey ? 'set' : 'MISSING (suno_credits, suno_generate_lyrics and older Suno cues will fail)'}, ` +
        `elevenlabs key ${config.elevenLabsApiKey ? 'set' : 'MISSING (tts_elevenlabs_* and sfx_elevenlabs_generate will fail — tts_generate does not need it)'}, ` +
        `local image mflux ${process.env.MFLUX_ZIMAGE_BIN ? process.env.MFLUX_ZIMAGE_BIN : '~/.local/bin/mflux-generate-z-image-turbo (default — set MFLUX_ZIMAGE_BIN if elsewhere)'}, ` +
        `local stt mlx-qwen3-asr ${process.env.QWEN3_ASR_BIN ? process.env.QWEN3_ASR_BIN : '~/.local/bin/mlx-qwen3-asr (default — set QWEN3_ASR_BIN if elsewhere)'}, ` +
        `mlx-serve ${process.env.MLX_SERVE_URL ? process.env.MLX_SERVE_URL : 'http://127.0.0.1:11234 (default — MLX Core.app / mlx-serve; this plugin never launches the app)'}, ` +
        `youtube data key ${config.youtubeApiKey ? 'set' : 'MISSING (youtube_topic_scout falls back to OAuth youtube.readonly)'}, ` +
        `sns platforms ${snsEnabled.length > 0 ? snsEnabled.join(',') : 'none'} (credential files found — others hidden from ListTools), ` +
        `sns channels ${channelDirs.length > 0 ? channelDirs.map((d) => `${d.channel}[${d.platforms.join(',')}]`).join(' ') : 'none (flat/default tokens only)'}, ` +
        describeToolGate(toolNames, process.env, jsonPatterns));
}
main().catch((error) => {
    // A refused command-line request is an answer. The server never started.
    if (process.argv[2])
        console.error(error instanceof Error ? error.message : String(error));
    else
        console.error('Failed to start social-flow MCP server:', error);
    process.exit(1);
});
