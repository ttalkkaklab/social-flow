import { promptSpans } from './scene-prompt.js';
import { cameraPromptSections } from './video-prompt.js';
// Restrict comparisons to the same named area. An empty background can coexist with
// an occupied foreground, and a passing object can leave an initially full area empty.
function frameArea(clause) {
    const edges = clause.matchAll(/\b(top|bottom|left|right)(?: edge| side)? of (?:the |this |that )?(?:frame|screen|image)\b|\b(?:frame|screen)[ -](top|bottom|left|right)\b/gi);
    const areas = new Set(Array.from(edges, match => (match[1] ?? match[2]).toLowerCase()));
    if (/\bforeground\b/i.test(clause))
        areas.add('foreground');
    if (areas.size === 1)
        return areas.values().next().value;
}
function conflictingArea(clauses) {
    const empty = new Set(), occupied = new Set(), alwaysEmpty = new Set();
    for (const clause of clauses) {
        const area = frameArea(clause);
        if (!area)
            continue;
        if (/\b(?:not|never|without|except|if|unless|once|when|until|initially|then|at first)\b/i.test(clause))
            continue;
        if (/\b(?:empty|clear|vacant)\b/i.test(clause)) {
            if (!/\b(?:keep|remains?|stays?|throughout|entire (?:shot|take)|at all times)\b/i.test(clause) ||
                /\b(?:empty|clear|vacant)\s+(?:of|except|around|for)\b/i.test(clause))
                continue;
            empty.add(area);
            // Only refuse an explicit whole-shot exclusion of this very area.
            if (/\b(?:frame|screen|image|foreground|edge|bottom|top|left|right)\s+(?:(?:is|stays|remains|completely|entirely|totally)\s+)*(?:empty|vacant)\s+(?:throughout(?: (?:the|this|that|same|whole|entire))* (?:shot|take)|at all times|for the (?:whole|entire) (?:shot|take))\b/i.test(clause))
                alwaysEmpty.add(area);
        }
        else if (!/\b(?:no|nothing|nobody|avoid|hide|exclude|outside|beyond|behind|above|below|away from|clear of)\b/i.test(clause) &&
            /\b(?:show|visible|appears?|occup(?:y|ies)|fill(?:s)?|bobs?|enters?|in view)\b/i.test(clause) &&
            /\b(?:in|at|along|across|occup(?:y|ies)|fill(?:s)?|enters?)\s+(?:(?:the|this|that|very|lower|upper)\s+)*(?:foreground|frame[ -](?:top|bottom|left|right)|(?:top|bottom|left|right)\b)/i.test(clause))
            occupied.add(area);
    }
    for (const area of occupied)
        if (alwaysEmpty.has(area))
            return { area, wholeShot: true };
    for (const area of occupied)
        if (empty.has(area))
            return { area, wholeShot: false };
}
function replayCue(clause) {
    if (/\b(?:do not|don['’]t|never|without|avoid|no)\s+(?:(?:a|an|ever)\s+)?(?:replay|repeat|restart)/i.test(clause))
        return false;
    return /\b(?:replay|repeat|restart)(?:s|ing)? (?:the |that |this )?(?:(?:very )?same|previous|preceding|entire)\b/i.test(clause) ||
        /\b(?:replay|repeat|restart)(?:s|ing)?\b[^.!?]{0,75}\bfrom (?:its|the) (?:beginning|start)\b/i.test(clause);
}
/** Review only visual instructions that reach H3, including an author's saved override. */
export function h3ActionCutWarnings(prompt, shots, dialogue) {
    const visual = promptSpans(prompt, dialogue).map(span => span.quoted ? ' ' : span.text).join('');
    const cuts = visual.split('Then cut directly.');
    const sections = cameraPromptSections(visual, shots.length, false) ??
        (cuts.length === shots.length && !/\[Shot \d+\]|^Shot \d+:/im.test(visual) ? cuts : undefined);
    if (!sections)
        return ['action_cut_scope_unconfirmed: Number the shot paragraphs to check action continuity and foreground directions at each cut.'];
    const warnings = [];
    let previousActions = [];
    let contactBeforeCut = false;
    for (const [index, body] of sections.entries()) {
        const section = body.replace(/^[ \t]*(?:Sound|Shot \d+ score):[^\r\n]*/gim, '');
        const shot = shots[index], previous = shots[index - 1];
        const clauses = section.split(/[.!?;\n]+|(?:,\s*(?:and\s+)?|\band\s+)(?=(?:keep|leave|show)\b)/i).map(s => s.trim()).filter(Boolean);
        const conflict = conflictingArea(clauses);
        if (conflict) {
            const message = 'action_framing_conflict: ' + shot.id + ' shows a subject in the ' + conflict.area +
                ' and asks to keep that area empty. Specify what stays visible there.';
            if (conflict.wholeShot)
                throw new Error(message);
            warnings.push(message);
        }
        // A request for a clear foreground can also remove the detail that establishes
        // a first-person view. An unobstructed POV is valid, so leave this as advice.
        if (/\b(?:POV|point[- ]of[- ]view|first[- ]person)\b/i.test(section) &&
            clauses.some(clause => /\bforeground\b/i.test(clause) && /\b(?:empty|clear|free of)\b/i.test(clause)) &&
            !clauses.some(clause => frameArea(clause) && !/\b(?:no|never|without|exclude|hide|empty|clear|free of)\b/i.test(clause))) {
            warnings.push('action_pov_anchor_unconfirmed: ' + shot.id +
                ' asks for a clear foreground in a POV shot. Name the visible cue that identifies the observer if the shot needs one.');
        }
        // An exact repeated event can also reveal a replay without an explicit replay verb.
        const actions = clauses.filter(clause => /\b(?:taps|presses|lands|catches|collides|touches|strikes|bounces|hits|falls)\b/i.test(clause) &&
            !/\b(?:sound|continues|keeps|again|another|second|before|until|without)\b/i.test(clause)).map(clause => clause.toLowerCase().replace(/\s+/g, ' '));
        const phaseOverlap = previous?.phase === 'start' && shot.phase === 'change' && contactBeforeCut;
        const markedReplay = /\b(?:intentional|deliberate|instant|slow[- ]motion|editorial) replay\b/i.test(section);
        if (previous && !markedReplay && (!shot.exchange || previous.exchange === shot.exchange) &&
            (phaseOverlap || clauses.some(replayCue) || (shot.exchange && actions.some(action => previousActions.includes(action))))) {
            warnings.push('action_cut_replay: ' + previous.id + ' → ' + shot.id +
                ' may show the same event twice. Check the outgoing action and the incoming pose. Keep a deliberate replay as directed.');
        }
        previousActions = actions;
        contactBeforeCut = clauses.some(clause => /\b(?:hits|strikes|makes contact|collides|touches down|lands)\b[^.!?]{0,70}\b(?:before (?:the|we) cut|then cut)\b/i.test(clause) &&
            !/\b(?:never|not|before (?:it|they|he|she)|almost|nearly)\b/i.test(clause));
    }
    return warnings;
}
