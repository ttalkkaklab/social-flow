import { actionQuotation, onScreenInscription, quotedSegments } from './prompt-language.js';
const actionSentences = (card) => {
    const { before, action, after } = (card.shot?.videoDesign ?? {});
    return [before, action, after, ...(card.moments ?? []).flatMap(moment => [moment.visible, moment.actionCue?.response, moment.actionCue?.consequence])]
        .filter((words) => typeof words === 'string' && !!words);
};
/** Words the viewer reads: named on their object, or declared in visibleText and quoted by a board sentence copied whole. */
export function letteringIn(prompt, cards) {
    const copies = cards.flatMap(card => card.shot?.visibleText?.length ? actionSentences(card).flatMap(sentence => {
        const starts = [];
        for (let at = prompt.indexOf(sentence); at >= 0; at = prompt.indexOf(sentence, at + 1))
            starts.push(at);
        return starts.map(start => ({ start, end: start + sentence.length, shown: card.shot.visibleText }));
    }) : []);
    return (quote) => {
        const lead = prompt.slice(0, quote.index);
        return onScreenInscription(lead) || actionQuotation(lead) || copies.some(({ start, end, shown }) => quote.index >= start && quote.index + quote[0].length <= end && shown.includes(quote[0].slice(1, -1)));
    };
}
/** Quotations that a later step would read as speech, reported while the shot is still being written. */
export function unplacedLettering(card) {
    const quotes = (words, placed = () => false) => typeof words === 'string'
        ? [...quotedSegments(words)].filter(quote => !placed(quote)).map(quote => quote[0].slice(1, -1)) : [];
    const { cue, target, path, end } = (card.shot?.cameraWork ?? {});
    const closing = card.shot?.videoDesign?.after;
    return {
        // video_plan reads a quotation here as speech, a cue taken from a line included.
        camera: [...new Set([cue, target, path, end, card.shot?.landing?.subject, card.shot?.landing?.crop].flatMap(words => quotes(words)))],
        action: [...new Set(actionSentences(card).map(sentence => sentence === closing ? 'End on ' + sentence : sentence)
                .flatMap(sentence => quotes(sentence, letteringIn(sentence, [card]))))],
    };
}
