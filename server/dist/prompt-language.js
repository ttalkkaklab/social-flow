import { createRequire } from 'node:module';
/**
 * Video prompts are English (owner directive 2026-10-31). Only dialogue keeps the video's own
 * language, and it rides inside quotation marks, so a quoted segment is exempt.
 */
const QUOTED_SEGMENT = /"[^"\n]*"|“[^”\n]*”|「[^」\n]*」|『[^』\n]*』|«[^»\n]*»|‘[^\n]*?’(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])'[^\n]*?'(?![\p{L}\p{N}])/gu;
const delimiters = [['"', '"'], ['“', '”'], ['「', '」'], ['『', '』'], ['«', '»'], ['‘', '’'], ["'", "'"]];
/** Identify displayed words by their carrier even if a character says them too. */
export function onScreenInscription(before) {
    const line = before.slice(-1024).split('\n').at(-1) ?? '';
    // A panel can introduce a list once, then show several quoted rows.
    // Stop at the first new sentence or attribution between inscriptions.
    const list = line.match(/\b(?:panel|screen|display|sign|card|page)\b(?:\s+[\w-]+){1,6}\s+(?:lines|rows|labels|entries)\s*[:,]\s*/iu);
    if (list && line.slice(list.index + list[0].length).split(QUOTED_SEGMENT).every(part => /^\s*(?:[,·/]\s*)?(?:(?:then|and|finally|a|an|the|large|small|bold|gold|red|white|blue)\s+)*$/iu.test(part)))
        return true;
    const lead = line.split(/[.!?]/).at(-1) ?? '';
    const carrier = /\b(?:sign|label|lettering|inscription|engraving|poster|placard|screen|display|badge|note|page|card|paper|envelope|ticket|shirt|book|wall|door|tag|stamp|banner|plaque|key|panel|counter|clock|dial|token|ring)\b/iu;
    const marking = /\b(?:marked|engraved|printed|inscribed|painted|labelled|labeled|stamped)\s+(?:with\s+)?[:=]?\s*$/iu;
    if (marking.test(lead))
        return true;
    const item = carrier.exec(lead);
    if (!item)
        return false;
    const ending = lead.slice(item.index + item[0].length);
    return /^\s+(?:reads?|says?|shows?|displays?|bears?|spells?|marked|printed|engraved|labeled|labelled|written|stamped|painted|reading)\s*[:=]?\s*$/iu.test(ending) ||
        /\b(?:on|across)\s+(?:(?:an?|the|her|his|its)\s+)?(?:[\w-]+\s+){0,2}$/iu.test(lead.slice(0, item.index)) &&
            /^\s+(?:is|are)\s*[:=]?\s*$/iu.test(ending);
}
/** Match a native H3 turn before and after gateway label resolution.
 * A direction may repeat a whole line as a cue without speaking it. */
export function nativeVoiceLabel(before) {
    return /\b(?:speaks|private inner voice, lips still|narration over the picture, lips still|voice from outside the frame) in the voice of (\{[\w-]+\.voice\}|<Audio \d+>):\s*$/iu.exec(before)?.[1];
}
/** Keep the performance cue immediately above the speaker's attribution. */
export function checkDeliveryCue(before, cue, number, speaker) {
    const rows = (text) => text.trim().split(/\r?\n/).map(row => row.trim());
    const prior = rows(before).slice(0, -1).join('\n').trimEnd();
    if (!('\n' + prior).endsWith('\n' + rows(cue).join('\n')))
        throw new Error('scene_dialogue_direction: keep the acting cue immediately before line ' + number + ' by ' + speaker + '.');
}
// Keep unquoted model instructions from suppressing an approved turn or
// adding a second script. A visible action may be timed to an existing line.
export function checkSpeechInstructions(prose, script) {
    const delivery = /\b(?:dialogue|lines?|turns?|speech|repl(?:y|ies)|sentences?|words?|voices?|speakers?|script|monologue|utterances?|narration|voiceover|conversation|audio)\b/i;
    const change = /\b(?:skip|omit|drop|mute|silence|suppress|ignore|remove|replace|change|repeat|redo|swap|switch|exchange|reverse|reorder|double|add|invent|improvise|translate|rewrite|paraphrase|alter|reassign|overdub|dub|leave out|cut out)\b/gi;
    const passive = /\b(?:omitted|skipped|dropped|muted|silenced|suppressed|censored|ignored|removed|replaced|changed|repeated|swapped|reversed|reordered|improvised|invented|translated|rewritten|paraphrased|altered|reassigned|dubbed|doubled|unspoken|inaudible|left (?:out|unsaid|unspoken)|cut out|unsaid|not (?:spoken|voiced|heard|read|delivered|audible)|(?:said|spoken|delivered|heard|read|voiced) (?:again|twice|three times))\b/i;
    const speechSubject = /\b(?:dialogue|lines?|turns?|speech|repl(?:y|ies)|sentences?|words?|voices?|speakers?|script|monologue|utterances?|narration|voiceover|conversation|audio)\b\s+(?:(?:should|must|will|shall|can|are|is|be|gets?|remains?|to|now|then|completely|all|each|also|only)\s+){0,6}$/i;
    const suppress = /\b(?:do not|don't|don’t|never|must not|does not|doesn't|doesn’t|will not|won't|won’t|avoid|without)\s+(?:\w+ly\s+)?(?:speak(?:ing)?|say(?:ing)?|voice|voicing|deliver(?:ing)?|read(?:ing)?|recit(?:e|ing)|utter(?:ing)?|respond(?:ing)?|answer(?:ing)?)\b/gi;
    const silence = /(?:^|[:,]|\band\b)\s*(?:(?:use|include|allow|have|with)\s+)?(?:no (?:spoken )?(?:dialogue|speech|speaking|voices?|lines?|words|audio)|(?:no one|nobody) speaks|silence only|(?:complete|total) silence)(?=\s*(?:$|,|\bat all\b|\b(?:throughout|for|during|in|across|over)\s+(?:(?:this|the|entire|whole|full)\s+)*(?:take|shot|scene|clip|video|sequence)\b))/i;
    const silentShot = /\b(?:keep|make|render|play|leave)\s+(?:(?:the|this|entire|whole|full)\s+)*(?:take|shot|scene|clip|video|sequence)\s+(?:(?:completely|entirely|totally)\s+)?(?:silent|muted|without (?:speech|dialogue|audio))\b/i;
    const wholeShot = /^(?:at all|ever|(?:throughout|for|during|in|across|over)\s+(?:(?:this|the|entire|whole|full)\s+)*(?:take|shot|scene|clip|video|sequence))\b/i;
    const added = /\b(?:say|says|speak|speaks|repl(?:y|ies)|answers?|asks?|whispers?|shouts?|yells?|tells?|mutters?|recites?|calls? out|responds?|narrates?|dialogue|spoken text|voiceover|line)\s*[:=–—]\s*[\p{L}\p{N}]/iu;
    for (const clause of prose.split(/[.!?;\n]/)) {
        const outcome = passive.exec(clause);
        if (script.length && outcome && speechSubject.test(clause.slice(0, outcome.index))) {
            throw new Error('scene_dialogue_direction: keep each approved turn intact and audible exactly once.');
        }
        if (script.length && (silence.test(clause) || silentShot.test(clause)))
            throw new Error('scene_dialogue_direction: the approved performance includes speech.');
        // A listener's silence can coincide with someone else's words. Inspect
        // what the verb suppresses before considering a reference to the whole shot.
        if (script.length)
            for (const withheld of clause.matchAll(suppress)) {
                const rest = clause.slice(withheld.index + withheld[0].length).trim();
                const object = rest.split(/,|\b(?:while|when|as|before|after|during|until|over|once|between|because|though|but|then|and)\b/i)[0].trim();
                const silentGesture = /^(?:a|one|a single|another) word\b/i.test(object);
                const command = /^(?:do not|don['’]t|never|must not|will not|won['’]t|avoid)\b/i.test(withheld[0]);
                if (delivery.test(object) && !silentGesture || command &&
                    (!rest || silentGesture || /^anything\b/i.test(rest) || wholeShot.test(rest))) {
                    throw new Error('scene_dialogue_direction: preserve the approved turns and their exact wording.');
                }
            }
        if (added.test(clause) || /\b(?:speak|say|read|deliver|recite)\b.{0,64}\b(?:twice|again|three times)\b/i.test(clause)) {
            throw new Error('scene_dialogue_direction: preserve the approved turns and their exact wording.');
        }
        for (const command of clause.matchAll(change)) {
            if (!script.length && /^(?:skip|omit|drop|mute|silence|suppress|ignore|remove|leave out|cut out)$/i.test(command[0]))
                continue;
            const before = clause.slice(0, command.index).trimEnd();
            if (/\b(?:no|never|without|avoid|not|don['’]t|doesn['’]t|cannot|mustn['’]t)\s*(?:\w+ly)?$/i.test(before))
                continue;
            const target = clause.slice(command.index + command[0].length).trim().split(/\b(?:before|after|as|while|when|during|until)\b/i)[0];
            if (delivery.test(target.split(/\s+/).slice(0, 6).join(' ')))
                throw new Error('scene_dialogue_direction: change spoken lines in the storyboard before writing the video prompt.');
        }
    }
}
/** Compare attributed turns only. A visible inscription or a cue may repeat one. */
export function checkNativeTurns(prompt, lines, labels) {
    const script = lines.map(line => line.tts);
    let turn = 0;
    for (const quote of quotedSegments(prompt, script)) {
        const voice = nativeVoiceLabel(prompt.slice(0, quote.index));
        if (!voice)
            continue;
        const key = lines[turn]?.speaker + '.voice';
        if (voice !== (labels ? labels[key] : '{' + key + '}'))
            throw new Error('scene_dialogue_speaker: keep each voice reference with its own spoken turn.');
        const cue = lines[turn]?.actingCue;
        if (cue)
            checkDeliveryCue(prompt.slice(0, quote.index), cue, turn + 1, lines[turn].speaker);
        if (quote[0].slice(1, -1) !== script[turn++])
            throw new Error('scene_dialogue_mismatch: keep the exact spoken words on the attributed turn.');
    }
    if (turn !== lines.length)
        throw new Error('scene_dialogue_speaker: a quoted cue cannot replace an attributed line.');
}
export function actionQuotation(before) {
    return /\b(?:on|upon|after|before|during|at|while|as|when|on hearing|at the words?|on the words?|at the line|on the line)\s*$/iu.test(before);
}
/** Match approved words first so embedded quotation marks stay part of their enclosing turn. */
export function* quotedSegments(prompt, lines = []) {
    const literals = [...new Set(lines.filter(Boolean))].sort((a, b) => b.length - a.length)
        .flatMap(line => delimiters.map(([open, close]) => (open + line + close).replace(/[$.*+?^{}()|[\]\\]/g, '\\$&')));
    const pattern = literals.length ? new RegExp(literals.join('|') + '|' + QUOTED_SEGMENT.source, 'gu') : QUOTED_SEGMENT;
    for (const quote of prompt.matchAll(pattern)) {
        // The elision in rock 'n' roll must not count as an extra spoken turn.
        if (/^['‘]n['’]$/i.test(quote[0]) && /\brock[ \t]+$/i.test(prompt.slice(0, quote.index)) &&
            /^[ \t]+roll\b/i.test(prompt.slice(quote.index + quote[0].length)))
            continue;
        yield quote;
    }
}
export const NON_LATIN_RUN = /[^\P{L}\p{Script=Latin}]+(?:[ \t]+[^\P{L}\p{Script=Latin}]+)*/u;
/** The first run of non-Latin letters outside quotation marks, or null for an English prompt. */
export function nonEnglishOutsideQuotes(prompt, lines = []) {
    let start = 0;
    for (const quote of quotedSegments(prompt, lines)) {
        const outside = prompt.slice(start, quote.index).match(NON_LATIN_RUN);
        if (outside)
            return outside[0];
        start = quote.index + quote[0].length;
    }
    const match = prompt.slice(start).match(NON_LATIN_RUN);
    return match ? match[0] : null;
}
const load = createRequire(import.meta.url);
export function checkVoiceoverDirection(direction, lines, compiled = false) {
    const contract = load('../../skills/_shared/voiceover-direction.js');
    contract.checkVoiceoverDirection(direction, lines, compiled);
    if (compiled && lines.some(line => line.voiceoverKind === 'inner_thought') && lines.every(line => line.delivery === 'voiceover'))
        contract.checkThoughtPerformance(direction);
}
