import { z } from 'zod';
import * as datago from './datago-client.js';
import * as naver from './naver-client.js';
import * as serp from './serp-client.js';
import * as stock from './stock-client.js';
import { defineTool } from './tool-define.js';
const SERP_QUOTA_LINE = 'One search = one SerpApi credit (free tier 250/month) — never repeat an identical search. For Korean-language research, consider naver_search first (Naver Open API, 25,000 calls/day — a much larger quota).';
const SEARCH_ARG_LINE = 'Shared search-tool arguments: query (search terms) · limit (result count) · page (page number). ' +
    'When fewer results come back than the engine produced, the response note says so — the truncated range is unreachable by paging, so read the note when present.';
const READ_HINT = { readOnlyHint: true, openWorldHint: true };
const GENERATE_HINT = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true };
const textResult = (message, isError = false) => ({
    content: [{ type: 'text', text: message }],
    isError,
});
const searchQuery = z.string().min(1).max(300);
const searchPage = z.number().int().min(1).max(5).optional();
const countryCode = z.string().regex(/^[a-z]{2}$/i, 'must be a 2-letter country code, e.g. kr, us').optional();
const langCode = z.string().min(2).max(7).optional();
const datagoTypeSchema = z.enum(['API', 'FILE']);
export const RESEARCH_TOOL_ENTRIES = [
    defineTool({
        name: 'serp_web_search',
        title: 'Google web search (SerpApi)',
        annotations: READ_HINT,
        sideEffect: 'read_only',
        description: `Google web search (SerpApi) — for research and fact-checking before storyboard authoring. For non-Korean material set country/language with gl/hl; for general Korean material use gl=kr&hl=ko. The server returns only organic/answer_box/knowledge_graph/related_questions. ${SEARCH_ARG_LINE} ${SERP_QUOTA_LINE}`,
        publishedSchema: {
            type: 'object',
            properties: {
                query: { type: 'string', description: 'Search terms (site:, filetype: and other operators supported)' },
                gl: { type: 'string', description: 'Two-letter country code, e.g. kr, us, vn' },
                hl: { type: 'string', description: 'Language code, e.g. ko, en, vi' },
                location: { type: 'string', description: 'Locality the results should be based on (optional), e.g. Seoul, South Korea' },
                limit: { type: 'number', description: 'Result count (default 10, max 10 — this engine fixes a page at 10 results). Need more? Raise page by 1. ' },
                page: { type: 'number', description: 'Page number (1 to 5) — only when page 1 lacks the evidence' },
                recency: {
                    type: 'string',
                    enum: ['hour', 'day', 'week', 'month', 'year'],
                    description: 'Recency filter — month/year recommended when verifying time-sensitive values (prices, deadlines, effective dates)',
                },
            },
            required: ['query'],
        },
        runtimeSchema: z.object({
            query: searchQuery,
            gl: countryCode,
            hl: langCode,
            location: z.string().max(120).optional(),
            limit: z.number().int().min(1).max(10).optional(),
            page: searchPage,
            recency: z.enum(['hour', 'day', 'week', 'month', 'year']).optional(),
        }),
        run: async (input) => {
            const result = await serp.webSearch(input);
            return textResult(result.text, result.isError);
        },
    }),
    defineTool({
        name: 'serp_news_search',
        title: 'Google news search (SerpApi)',
        annotations: READ_HINT,
        sideEffect: 'read_only',
        description: `Google news search (SerpApi) — for checking fresh developments, announcements, and rollouts. Use to cross-verify time-sensitive values (prices, deadlines, effective dates) before they go into content. This engine has no recency filter or sort parameter (they cannot be combined with a query) — to narrow by announcement date use serp_web_search recency, serp_naver_search period, or naver_search (sort=date). ${SEARCH_ARG_LINE} ${SERP_QUOTA_LINE}`,
        publishedSchema: {
            type: 'object',
            properties: {
                query: { type: 'string', description: 'Search terms' },
                gl: { type: 'string', description: 'Two-letter country code, e.g. kr, us' },
                hl: { type: 'string', description: 'Language code, e.g. ko, en' },
                limit: {
                    type: 'number',
                    description: 'Articles to return (default 10, max 20). This engine has no result-count parameter — the server trims the response, and a smaller value still bills as one search',
                },
            },
            required: ['query'],
        },
        runtimeSchema: z.object({
            query: searchQuery,
            gl: countryCode,
            hl: langCode,
            limit: z.number().int().min(1).max(serp.SERP_NEWS_MAX_LIMIT).optional(),
        }),
        run: async (input) => {
            const result = await serp.newsSearch(input);
            return textResult(result.text, result.isError);
        },
    }),
    defineTool({
        name: 'serp_naver_search',
        title: 'Naver search (via SerpApi)',
        annotations: READ_HINT,
        sideEffect: 'read_only',
        description: `Naver search (via SerpApi) — the fallback when naver_search (the official Open API) has no key or an exhausted quota, and the lane for **video search** and the period filter, which the official API lacks. where=web(default)|news|image|video. If the official API can run the same search, use naver_search first — its quota is two orders of magnitude larger. ${SEARCH_ARG_LINE} ${SERP_QUOTA_LINE}`,
        publishedSchema: {
            type: 'object',
            properties: {
                query: { type: 'string', description: 'Search terms (NOT/OR/site: operators supported)' },
                where: {
                    type: 'string',
                    enum: ['web', 'news', 'image', 'video'],
                    description: 'web=web documents (default) | news | image | video (a type the official Open API lacks)',
                },
                page: { type: 'number', description: 'Page number (1 to 5)' },
                sort: {
                    type: 'string',
                    enum: ['relevance', 'latest', 'oldest'],
                    description: 'Sort order (default relevance). oldest is where=news only — an error on any other type',
                },
                period: {
                    type: 'string',
                    enum: ['1h', '1d', '1w', '1m', '3m', '6m', '1y'],
                    description: 'Recency filter — narrow to a recent window when verifying time-sensitive values. The official Open API does not have this',
                },
                limit: { type: 'number', description: 'Results to return (default 10, max 50). How many arrive per call varies by where and query (measured: web 15 · news 10 · video 68 · image 48) — when more arrive than limit, the response note carries the truncated count and what to do' },
            },
            required: ['query'],
        },
        runtimeSchema: z.object({
            query: searchQuery,
            where: z.enum(['web', 'news', 'image', 'video']).optional(),
            page: searchPage,
            sort: z.enum(['relevance', 'latest', 'oldest']).optional(),
            period: z.enum(serp.SERP_NAVER_PERIODS).optional(),
            limit: z.number().int().min(1).max(serp.SERP_NAVER_MAX_LIMIT).optional(),
        }),
        run: async (input) => {
            const result = await serp.naverSearch(input);
            return textResult(result.text, result.isError);
        },
    }),
    defineTool({
        name: 'serp_image_search',
        title: 'Google image search (SerpApi)',
        annotations: READ_HINT,
        sideEffect: 'read_only',
        description: `Google image search (SerpApi) — for storyboard references and composition research, checking what products/places/people actually look like, and collecting visual grounding for image-generation prompts. Returns source URL, resolution, and origin. **If you are hunting material to place into content as-is, always set license** — unfiltered results are images with unverified copyright, and putting them in a post is infringement. For a picture of your own, generate it (image_plan → image_execute) — no rights issues — but when it shows a real document or object, look the real thing up here first and save what you viewed (prop-research.md). ${SEARCH_ARG_LINE} ${SERP_QUOTA_LINE}`,
        publishedSchema: {
            type: 'object',
            properties: {
                query: { type: 'string', description: 'Search terms (site: and other operators supported)' },
                gl: { type: 'string', description: 'Two-letter country code, e.g. kr, us' },
                hl: { type: 'string', description: 'Language code, e.g. ko, en' },
                limit: { type: 'number', description: 'Result count (default 20, max 50) — the engine returns 100 at a time, so a smaller value still bills as one search. **One page slot covers 100 items, so items 51-100 are unreachable in any combination** — if you need that range, narrow with filters (size/aspect/license) or the query' },
                page: { type: 'number', description: 'Page number (1 to 5) — one slot covers 100 items, so page=2 begins at item 101 (51-100 are skipped). The position in results is this engine\'s global rank, unchanged' },
                size: {
                    type: 'string',
                    enum: ['large', 'medium', 'icon', '2mp', '4mp', '8mp', '15mp'],
                    description: 'Image size — for high-res short-form backgrounds, large or above is recommended',
                },
                aspect: {
                    type: 'string',
                    enum: ['square', 'tall', 'wide', 'panoramic'],
                    description: 'Aspect ratio — use tall for 9:16 portrait-format references',
                },
                imageType: {
                    type: 'string',
                    enum: ['photo', 'clipart', 'lineart', 'animated', 'face'],
                    description: 'Image kind (photo | clipart | lineart | animated=GIFs | face)',
                },
                license: {
                    type: 'string',
                    enum: ['free', 'commercial', 'modify', 'modify_commercial', 'creative_commons'],
                    description: 'License scope — material going into posts needs commercial (commercial use allowed) or stronger; use modify_commercial if you will also edit it',
                },
                color: {
                    type: 'string',
                    enum: ['bw', 'trans', 'red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink', 'white', 'gray', 'black', 'brown'],
                    description: 'Dominant color — trans=transparent background (logo/overlay material)',
                },
                safe: { type: 'boolean', description: 'Adult-content filter (default true=on)' },
            },
            required: ['query'],
        },
        runtimeSchema: z.object({
            query: searchQuery,
            gl: countryCode,
            hl: langCode,
            limit: z.number().int().min(1).max(serp.SERP_IMAGE_MAX_LIMIT).optional(),
            page: searchPage,
            size: z.enum(serp.IMAGE_SIZES).optional(),
            aspect: z.enum(serp.IMAGE_ASPECTS).optional(),
            imageType: z.enum(serp.IMAGE_TYPES).optional(),
            license: z.enum(serp.IMAGE_LICENSES).optional(),
            color: z
                .enum(['bw', 'trans', 'red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink', 'white', 'gray', 'black', 'brown'])
                .optional(),
            safe: z.boolean().optional(),
        }),
        run: async (input) => {
            const result = await serp.imageSearch(input);
            return textResult(result.text, result.isError);
        },
    }),
    defineTool({
        name: 'stock_search',
        title: 'Free stock search (Pexels · Pixabay · NASA · Commons)',
        annotations: READ_HINT,
        sideEffect: 'read_only',
        description: 'Free, commercially usable photos and clips for a cut that needs the real thing — an actual place, era, event or live action — at zero generation cost. Searches Pexels and Pixabay (PEXELS_API_KEY / PIXABAY_API_KEY; a missing key skips that provider with a note), the NASA Image and Video Library and Wikimedia Commons (no key). Every item returns a ready `visual.license` block (provider, page url, license name and url, commercial/modify flags, attribution text, retrievedAt) — store it verbatim on the `visual.source: "stock"` cut; check-scenes.js warns when the license record is missing. Commons results are filtered to public domain, CC0 and plain CC BY (share-alike, non-commercial and no-derivatives files are dropped and counted) because an edited, monetized cut cannot carry those terms. This tool does not download: fetch `files[0].url` with curl into storyboard/footage/ (video, as footage/s<n>-<provider>-<id>.mp4) or storyboard/images/stock/ (photo); Commons video is WebM and needs an ffmpeg transcode. People, logos and brands in frame stay a separate rights question on every provider; NASA insignia and identifiable current astronauts are excluded from commercial use. English keywords work best on Pexels, Pixabay and NASA. Read-only; Pexels allows 200 requests/hour, Pixabay 100/minute.',
        publishedSchema: {
            type: 'object',
            properties: {
                query: { type: 'string', description: 'Search terms — a concrete subject in English ("1960s street tram", "rice paddy aerial"); Pixabay reads the first 100 characters' },
                media: { type: 'string', enum: ['video', 'photo'], description: 'video (default) for a stock_video cut · photo for a still_camera source image' },
                providers: {
                    type: 'array',
                    items: { type: 'string', enum: ['pexels', 'pixabay', 'nasa', 'commons'] },
                    description: 'Which providers to ask (default all four). NASA for space, earth science and aviation history; Commons for archival and historical files',
                },
                orientation: { type: 'string', enum: ['portrait', 'landscape', 'square', 'any'], description: 'portrait for a 9:16 short, landscape for 16:9 long-form (default any). Applied after the call; NASA reports no dimensions' },
                limit: { type: 'number', description: 'Items per provider (default 8, max 30; NASA pages 10 at a time)' },
                minWidth: { type: 'number', description: 'Minimum pixel width — 1080 for a portrait short, 1920 for landscape' },
                minDuration: { type: 'number', description: 'Video only — shortest clip in seconds to keep' },
                maxDuration: { type: 'number', description: 'Video only — longest clip in seconds to keep (long archive reels are trimmed with visual.in)' },
                locale: { type: 'string', description: 'Pexels locale (ko-KR, en-US) or a Pixabay two-letter lang; Commons and NASA ignore it' },
            },
            required: ['query'],
        },
        runtimeSchema: z.object({
            query: searchQuery,
            media: z.enum(stock.STOCK_MEDIA).optional(),
            providers: z.array(z.enum(stock.STOCK_PROVIDERS)).min(1).optional(),
            orientation: z.enum(stock.STOCK_ORIENTATIONS).optional(),
            limit: z.number().int().min(1).max(stock.STOCK_MAX_LIMIT).optional(),
            minWidth: z.number().int().min(1).optional(),
            minDuration: z.number().min(0).optional(),
            maxDuration: z.number().min(0).optional(),
            locale: langCode,
        }),
        run: async (input) => {
            const result = await stock.stockSearch(input);
            return textResult(result.text, result.isError);
        },
    }),
    defineTool({
        name: 'serp_trending_now',
        title: 'Google trending searches (SerpApi)',
        annotations: READ_HINT,
        sideEffect: 'read_only',
        description: 'Google Trends trending searches (SerpApi engine=google_trends_trending_now) — answers "what is rising in this country right now", with search volume and growth rate (read-only). For the SNS-issue section of topic-scout and timeliness calls in the grow-* loops. It reflects Google search, not SNS engagement, and searchVolume/increasePct are bucketed estimates from Google (2,000,000 · 1000%), so use them only to compare ranks. The engine takes no query — pick the country with geo and the window with hours; only four windows exist: 4, 24, 48, 168. This engine has no page. One call = one SerpApi credit (free tier 250/month) — do not repeat the same geo/hours within a session.',
        publishedSchema: {
            type: 'object',
            properties: {
                geo: { type: 'string', description: 'Two-letter country code (default KR). US for the United States, JP for Japan' },
                hours: {
                    type: 'number',
                    enum: [4, 24, 48, 168],
                    description: 'How many recent hours of trending to cover (default 24). Google\'s four fixed windows — 4 | 24 | 48 | 168 (7 days)',
                },
                categoryId: {
                    type: 'number',
                    description: 'Optional category narrowing. 3=Business and Finance · 4=Entertainment · 7=Health · 14=Politics · 16=Shopping · 17=Sports · 18=Technology · 19=Travel — all categories when omitted',
                },
                onlyActive: { type: 'boolean', description: 'true returns only queries still rising now (default false — everything that spiked at least once inside the window)' },
                hl: { type: 'string', description: 'Language code, e.g. ko, en — affects only how category names are written' },
                limit: { type: 'number', description: 'Result count (default 20, max 50). The engine returns hundreds at a time, so a smaller value still bills as one call' },
            },
        },
        runtimeSchema: z.object({
            geo: countryCode,
            hours: z.union([z.literal(4), z.literal(24), z.literal(48), z.literal(168)]).optional(),
            categoryId: z.number().int().min(1).max(30).optional(),
            onlyActive: z.boolean().optional(),
            hl: langCode,
            limit: z.number().int().min(1).max(serp.SERP_TRENDING_MAX_LIMIT).optional(),
        }),
        run: async (input) => {
            const result = await serp.trendingNow(input);
            return textResult(result.text, result.isError);
        },
    }),
    defineTool({
        name: 'naver_search',
        title: 'Naver search (official Open API)',
        annotations: READ_HINT,
        sideEffect: 'read_only',
        description: `${SEARCH_ARG_LINE} ` +
            'Naver Open API search (official, 25,000 free calls/day) — the first-line tool for Korean-language research. type picks one of 8: news | blog=blog reviews | web=web documents | cafe=cafe posts (real-user sentiment) | kin=JisikiN Q&A (questions people genuinely ask — strong for short-form topic mining) | image | encyc=encyclopedia (term definitions) | local=local businesses (address, coordinates, phone). For Korean trends, real-user reviews, and domestic news this beats Google on accuracy. The server strips the <b> highlights and returns only the evidence fields; local converts coordinates to latitude/longitude. ' +
            '**Parameter constraints differ per type** — web/encyc do not support sorting (the server rejects a sort argument); local uses a sort=random|comment scheme with a 5-result cap and no paging; imageSize is type=image only. Book, shopping, academic, and movie search no longer exist — Naver shut them down (still in the official docs, but calling them returns 404) — fall back to serp_web_search if needed. For video search use serp_naver_search (where=video).',
        publishedSchema: {
            type: 'object',
            properties: {
                query: { type: 'string', description: 'Search terms' },
                type: {
                    type: 'string',
                    enum: ['news', 'blog', 'web', 'cafe', 'kin', 'image', 'encyc', 'local'],
                    description: 'news (default) | blog=blog reviews | web=web documents | cafe=cafe posts | kin=JisikiN questions | image | encyc=encyclopedia | local=local businesses',
                },
                limit: { type: 'number', description: 'Result count (default 10, max 30 — the API caps local at 5)' },
                page: { type: 'number', description: 'Page number (from 1) — only when page 1 lacks the evidence. The big quota lets you page deeper than serp_* (1-5), but the API rejects anything where (page-1)×limit+1 exceeds 1,000. local has no paging' },
                sort: {
                    type: 'string',
                    enum: ['sim', 'date', 'random', 'comment'],
                    description: 'news/blog/cafe/kin/image: sim=by relevance (default) | date=newest first · local: random=by relevance | comment=most-reviewed first · web/encyc: no sorting',
                },
                imageSize: {
                    type: 'string',
                    enum: ['all', 'large', 'medium', 'small'],
                    description: 'Image size filter (type=image only)',
                },
            },
            required: ['query'],
        },
        runtimeSchema: z.object({
            query: searchQuery,
            type: z
                .enum(naver.NAVER_SEARCH_TYPES, {
                errorMap: () => ({
                    message: `Available: ${naver.NAVER_SEARCH_TYPES.join(' | ')}. ` +
                        'book, doc, shop, and movie are APIs Naver has retired — they linger in the official docs ' +
                        'but calling them returns 404. Do not retry; use serp_web_search instead.',
                }),
            })
                .optional(),
            limit: z.number().int().min(1).max(30).optional(),
            page: z.number().int().min(1).max(1000).optional(),
            sort: z.enum(naver.NAVER_SORTS).optional(),
            imageSize: z.enum(naver.NAVER_IMAGE_FILTERS).optional(),
        }),
        run: async (input) => {
            const result = await naver.naverSearch(input);
            return textResult(result.text, result.isError);
        },
    }),
    defineTool({
        name: 'datago_search',
        title: 'data.go.kr dataset search',
        annotations: READ_HINT,
        sideEffect: 'read_only',
        description: 'data.go.kr (Korea open-data portal) dataset search (no auth, no quota) — finds official statistics and status data from government agencies by keyword. As numeric grounding for content, this primary data beats re-quoting articles. Omitting type searches both open-API and file datasets. Pass the result\'s publicDataPk+type to datago_detail for the collection path (download identifier, endpoint). Agency-name + topic combinations work well as queries (e.g. "관광 통계", "소상공인 현황" — the portal is Korean-language).',
        publishedSchema: {
            type: 'object',
            properties: {
                query: { type: 'string', description: 'Search terms (topic words, plus the agency name when useful)' },
                type: { type: 'string', enum: ['API', 'FILE'], description: 'API=open API | FILE=file dataset (CSV etc.) — both when omitted' },
                page: { type: 'number', description: 'Page number (from 1)' },
                limit: { type: 'number', description: 'Results per type (default 10, max 20)' },
            },
            required: ['query'],
        },
        runtimeSchema: z.object({
            query: z.string().min(1).max(100),
            type: datagoTypeSchema.optional(),
            page: z.number().int().min(1).max(50).optional(),
            limit: z.number().int().min(1).max(20).optional(),
        }),
        run: async (input) => {
            const result = await datago.searchDatasets(input);
            return textResult(result.text, result.isError);
        },
    }),
    defineTool({
        name: 'datago_detail',
        title: 'data.go.kr dataset detail',
        annotations: READ_HINT,
        sideEffect: 'read_only',
        description: 'data.go.kr dataset detail lookup (no auth) — for FILE datasets it extracts the download identifier (publicDataDetailPk) and the odcloud API path; for API datasets, endpoint clues (Swagger, request URLs, usage-guide document links). The metadata (providing agency, modified date, update cadence, license scope) feeds source attribution and freshness judgment. Pass publicDataPk and type through from the datago_search response.',
        publishedSchema: {
            type: 'object',
            properties: {
                publicDataPk: { type: 'string', description: 'publicDataPk from the datago_search response (numeric string)' },
                type: { type: 'string', enum: ['API', 'FILE'], description: 'type from the datago_search response' },
            },
            required: ['publicDataPk', 'type'],
        },
        runtimeSchema: z.object({
            publicDataPk: z.string().regex(/^\d+$/, 'publicDataPk is the numeric id from datago_search'),
            type: datagoTypeSchema,
        }),
        run: async (input) => {
            const result = await datago.datasetDetail(input);
            return textResult(result.text, result.isError);
        },
    }),
    defineTool({
        name: 'datago_file_download',
        title: 'data.go.kr file download',
        annotations: GENERATE_HINT,
        sideEffect: 'filesystem_write',
        description: 'data.go.kr raw file download (no auth) — saves the actual file (CSV etc.) locally and returns encoding detection plus a 6-row head preview (100MB cap). Use publicDataPk/publicDataDetailPk straight from the datago_detail response. The fastest file-collection path — usable immediately, no usage application (활용신청) needed. If the preview encoding is euc-kr, convert with iconv before Read. saveDir is best placed under the topic directory (data/<channel>/episodes/<topic>/storyboard/) — omitted, it saves to a temp directory.',
        publishedSchema: {
            type: 'object',
            properties: {
                publicDataPk: { type: 'string', description: 'publicDataPk from the datago_detail response' },
                publicDataDetailPk: { type: 'string', description: 'publicDataDetailPk from the datago_detail response (the full uddi:… value, suffix included)' },
                saveDir: { type: 'string', description: 'Absolute directory path to save into (omitted: social-flow-datago/ under the OS temp directory)' },
            },
            required: ['publicDataPk', 'publicDataDetailPk'],
        },
        runtimeSchema: z.object({
            publicDataPk: z.string().regex(/^\d+$/),
            publicDataDetailPk: z.string().min(1).max(200),
            saveDir: z
                .string()
                .regex(/^\//, 'saveDir must be an absolute path')
                .optional(),
        }),
        run: async (input) => {
            const result = await datago.downloadFile(input);
            return textResult(result.text, result.isError);
        },
    }),
    defineTool({
        name: 'datago_file_fetch',
        title: 'data.go.kr file row fetch',
        annotations: READ_HINT,
        sideEffect: 'read_only',
        description: 'Row-level fetch of a data.go.kr file dataset via the odcloud JSON API (auth key + **a usage application (활용신청) for this specific API is required**) — fetches only the pages you need instead of the whole file. Use instead of datago_file_download when you need a few rows of a large (tens of MB) dataset. Error -4 = the key has no usage application for this API — file one on the portal (auto-approved) and retry, or fall back to datago_file_download (no auth). publicDataPk/uddi are the components of datago_detail\'s odcloudPath.',
        publishedSchema: {
            type: 'object',
            properties: {
                publicDataPk: { type: 'string', description: 'publicDataPk from the datago_detail response' },
                uddi: { type: 'string', description: 'publicDataDetailPk from the datago_detail response (the full uddi:… value)' },
                page: { type: 'number', description: 'Page number (from 1)' },
                limit: { type: 'number', description: 'Row count (default 10, max 50)' },
            },
            required: ['publicDataPk', 'uddi'],
        },
        runtimeSchema: z.object({
            publicDataPk: z.string().regex(/^\d+$/),
            uddi: z.string().min(1).max(200),
            page: z.number().int().min(1).max(100_000).optional(),
            limit: z.number().int().min(1).max(50).optional(),
        }),
        run: async (input) => {
            const result = await datago.fetchFileRows(input);
            return textResult(result.text, result.isError);
        },
    }),
    defineTool({
        name: 'datago_api_call',
        title: 'data.go.kr standard open-API call',
        annotations: READ_HINT,
        sideEffect: 'read_only',
        description: 'Calls a data.go.kr standard open API (apis.data.go.kr) (auth key + **a usage application (활용신청) for this specific API is required**) — assembles parameters and serviceKey onto the path and issues a GET. Check the path/parameter contract first in datago_detail\'s endpoint/requestUrls or the usage-guide docs — do not guess parameters and call repeatedly (it burns the daily traffic). Many of these APIs answer in XML — request JSON where the API supports a dataType/_type=JSON parameter. On auth rejection, check the usage application first.',
        publishedSchema: {
            type: 'object',
            properties: {
                path: { type: 'string', description: 'Path below apis.data.go.kr (e.g. 1360000/VilageFcstInfoService_2.0/getUltraSrtNcst)' },
                params: {
                    type: 'object',
                    additionalProperties: { type: ['string', 'number', 'boolean'] },
                    description: 'Query parameters (serviceKey is injected by the server — do not include it)',
                },
            },
            required: ['path'],
        },
        runtimeSchema: z.object({
            path: z
                .string()
                .min(1)
                .max(300)
                .regex(/^[\w.\-/]+$/, 'path is the segment after apis.data.go.kr/, e.g. 1360000/VilageFcstInfoService_2.0/getUltraSrtNcst'),
            params: z
                .record(z.union([z.string().max(500), z.number(), z.boolean()]))
                .refine((p) => !Object.keys(p).some((k) => /^servicekey$/i.test(k)), {
                message: 'serviceKey is injected by the server — do not pass it',
            })
                .optional(),
        }),
        run: async (input) => {
            const result = await datago.callOpenApi(input);
            return textResult(result.text, result.isError);
        },
    }),
];
export const RESEARCH_TOOLS = RESEARCH_TOOL_ENTRIES.map((entry) => entry.tool);
export const RESEARCH_ROUTES = Object.fromEntries(RESEARCH_TOOL_ENTRIES.map((entry) => [entry.tool.name, entry.handler]));
