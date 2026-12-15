import { z } from 'zod';
import { nonEnglishOutsideQuotes, quotedSegments } from './prompt-language.js';
import { bystandersOf } from './shot-image-basis.js';
// Catch common instructions that belong to the shot or script. Natural language is open-ended.
// The director still checks the suggested gestures against the people visible in the picture.
const otherDirections = [
    // Speech, including unquoted lines. Allow silent responses such as "nods in reply".
    /\b(?:say|speak|talk|whisper|shout|sing|yell|chant|murmur|utter|ask|exclaim|call|tell|scream|holler|mutter|convers|recit|announc|narrat|address|vocaliz|chat|cry|crie|cheer|bellow|hum|swear|blurt|chatter|proclaim|pronounc|declar|squeal|roar|quipp|gossip|confer|argu|debat|echo)(?:s|es|e|d|ed|ing|ting)?\b/i,
    /\b(?:said|spoke|told|aloud|out loud|in chorus|verbally|spoken|words?|lyrics?|conversation|audible|audibly|dialogue|voices?|voice[- ]?over|speech|monologue|narration|sang|cried)\b/i,
    // A response must name the gesture. A bare "with" can also introduce a spoken answer.
    /\b(?:(?:respond|answer)(?:s|ed|ing)?|(?<!in )repl(?:y|ies|ied|ying))\b(?! (?:with|by) (?:\w+ ){0,3}(?:nod|shake|smile|glance|look|gesture|shrug|wave|bow|blink|tilt|turn|dip|point|frown|grin|wink|salute|(?:raised|lowered|lifted) (?:glass|goblet|cup|hand)|raising|lowering|lifting|nodding|shaking|smiling|bowing|turning|glancing|waving|shrugging)\b)/i,
    // Shot boundaries, camera commands, sound cues and timing.
    /\b(?:camera|dolly|zoom|pan(?:s|ning)?|shot|scene|cut(?:s|ting)? to|fade(?:s)? (?:out|to)|dissolve|soundtrack|audio|seconds|secs|minutes|one second|a second later|frame \d+|\d+(?:\.\d+)?\s*(?:s|seconds?|frames?))\b/i,
    // Entrances, departures and additions to the cast.
    /\b(?:new|additional|extra|more) (?:\w+ ){0,2}(?:guests?|people|extras?|characters?|crowd|waiters?|servants?|diners?|men|women|figures?)\b/i,
    /\b(?:enter|exit|appear|disappear|arriv|add|introduc|insert|spawn|emerg|materializ|vanish)(?:s|es|e|d|ed|ing)?\b/i,
    /\b(?:departs?|(?:into|out of) (?:the )?(?:frame|view|picture|hall|room|scene)|(?:from|to) off[- ]?screen|join(?:s|ing)? (?:the|a) (?:guests|crowd|group))\b/i,
    /\b(?:(?:walk|step|come|run|slip|file|move|drift|stride|stroll|march|burst|pour|stream|sneak|wander)s?|rush(?:es)?) (?:in|out|into|through (?:the )?door(?:way)?)\b(?! (?:step|turn|different|opposite|place|time|sync|unison|position|formation|pairs|line)\b)/i,
];
// A hand holding a cup is not a hold on the performance. Require an explicit pause.
const stillness = [
    /\b(?:motionless|frozen|immobile|unmoving|stationary|static|stillness|freezes?|standstill|petrified)\b/i,
    /\b(?:(?:stay|remain|stand|hold|keep|sit)s?|is|are) (?:perfectly |completely |absolutely |very )?(?:still|fixed|rigid)\b/i,
    /\b(?:(?:not|never|don['’]t|doesn['’]t|won['’]t) (?:move|budge|stir)|(?:no one|nobody|nothing) moves|no (?:motion|movement)|without moving|not moving)\b/i,
    /\bholds? (?:the|their|his|her) (?:poses?|positions?|breath)\b/i,
];
const intentionalPause = /\b(?:pause|wait|halt|stop)s?\b|\b(?:stunned|suspended|unchanged|at attention|mid-gesture)\b/i;
const normalized = (text) => text.normalize('NFKC').replace(/\s+/g, ' ');
function silentDirection(text) {
    const words = normalized(text);
    return /[a-z]/i.test(words) && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(text) && !/[{}\[\]<>:"“”]/.test(words) &&
        !nonEnglishOutsideQuotes(words) && ![...quotedSegments(words)].length && !otherDirections.some(pattern => pattern.test(words));
}
export const backgroundAction = z.discriminatedUnion('mode', [
    z.object({ mode: z.literal('absent') }).strict(),
    z.object({ mode: z.enum(['motion', 'hold']), cue: z.string().trim().min(1).max(400).refine(silentDirection, 'Write one line of English background direction for people already visible. Keep speech, timing, camera, edits and media slots out of the cue.') }).strict(),
]).superRefine((action, ctx) => {
    if (action.mode === 'absent')
        return;
    const words = normalized(action.cue);
    const fixed = stillness.some(pattern => pattern.test(words));
    if (action.mode === 'motion' && fixed)
        ctx.addIssue({ code: 'custom', path: ['cue'], message: 'Describe a visible change for motion. Use hold for deliberate stillness.' });
    if (action.mode === 'hold' && !fixed && !intentionalPause.test(words))
        ctx.addIssue({ code: 'custom', path: ['cue'], message: 'Name the people who hold still and the reason for the pause.' });
});
// A place suggests a review, never permission to populate a picture.
export function checkForBackgroundPeople(card, place, paragraph) {
    const possible = /\b(?:crowds?|guests|background guest|guest in the background|spectators?|onlookers?|bystanders?|audience|extras|banquet|ballroom|reception|orchestra|musicians?|violinists?|marketplace|grandstand|commuters|diners|patrons|passersby|background people)\b|연회|무도회|군중|관중|하객|악단|행인|구경꾼|손님들|인파|엑스트라/i;
    const design = card.shot?.videoDesign;
    return !!card.visual?.extras || !!bystandersOf(card).length ||
        [card.place, place, card.summary, paragraph, design?.before, design?.action, card.timeline?.action,
            card.visual?.action, card.pictureSources?.shot_reference?.opening].some(text => typeof text === 'string' && possible.test(text));
}
export function backgroundAdvice(cards, place, h3, paragraphs) {
    return cards.flatMap((card, index) => {
        const action = card.shot?.backgroundAction;
        if (action) {
            if (h3 || action.mode === 'absent')
                return [];
            return [{ code: 'background_action_manual', detail: card.id + ' uses a model that requires the background cue in its authored prompt. Check the submitted text against: ' + action.cue }];
        }
        if (!checkForBackgroundPeople(card, place, paragraphs?.[index]))
            return [];
        return [{ code: 'background_action_unchecked', detail: card.id + ': inspect the picture for background people. ' +
                    (h3 ? 'Set shot_prompt.backgroundAction to motion with distinct silent gestures, hold for intentional stillness, or absent for no background people.'
                        : 'Direct their independent gestures or deliberate stillness in this shot of the video prompt.') }];
    });
}
// Only the complete generated line is owned by the card, including after prompt_read → prompt_write.
const ownedLine = /^[ \t]*Silent background (?:action|hold): [^\r\n\u2028\u2029]+? \(existing people only\)[ \t]*(?:\r?\n|$)/gm;
export function clearBackgroundLines(prompt) {
    const rest = prompt.replace(ownedLine, '');
    if (/(?:^|\s)Silent background (?:action|hold):/i.test(rest))
        throw new Error('background_action_scope: keep each generated background cue on its own line or remove it from the draft.');
    return rest;
}
export function backgroundLine(card) {
    if (!card.shot?.backgroundAction)
        return '';
    const action = backgroundAction.parse(card.shot.backgroundAction);
    if (action.mode === 'absent')
        return '';
    return 'Silent background ' + (action.mode === 'hold' ? 'hold' : 'action') + ': ' + action.cue + ' (existing people only)';
}
