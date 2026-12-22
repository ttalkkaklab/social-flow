const SCALE_RANK = {
    els: 0, ls: 1, ws: 1, fs: 2, mfs: 3, ms: 4, mcu: 5, cu: 6, choker: 7, ecu: 8,
};
const WIDE_SCALES = new Set(['els', 'ls', 'ws', 'fs', 'mfs']);
const TIGHT_SCALES = new Set(['cu', 'choker', 'ecu']);
const stripQuotes = (s) => s.replace(/"[^"\n]*"|“[^”\n]*”|「[^」\n]*」|『[^』\n]*』|'[^'\n]*'/gu, ' ');
// The author reads the full scene in any language. These conservative defaults cover
// missing opening decisions only. Never infer the opening from the last picture.
const fear = /공포|두려|불안|긴장|불길|무서|초조|\b(fear(?:ful|ing|s)?|afraid|dread|terror|terrified|uneasy|unease|anxiety|anxious|suspense|tension|panic\w*)\b/i;
const loss = /슬픔|슬프|상실|고립|고독|외로|외롭|쓸쓸|절망|소외|연민|\b(grief|griev\w*|sad\w*|loss|lonel\w*|isolat\w*|despair|compassion)\b/i;
const face = /얼굴|표정|눈물|눈빛|시선|입술|미소|\b(face|expression|gaze|eyes|tears?|lips?|smile)\b/i;
const rules = [
    { intent: /경외|압도|무력|\b(awe|overwhelmed|powerless\w*)\b/i, cue: /풍경|지평선|광활|거대|\b(vast|tiny|dwarfed|horizon|landscape)\b/i,
        size: 'els', why: 'Keep a human reference against the full expanse. A closer view loses the scale difference.' },
    { intent: loss, cue: /빈자리|빈 의자|텅 빈|혼자|홀로|\b(alone|empty|vacant|apart)\b/i,
        size: 'ws', why: 'Let the audience discover the absence in the space around the person. A face alone hides it.' },
    { intent: fear, cue: /배경|뒤편|뒤에서|뒷문|복도|\b(background|behind|doorway|corridor|hallway)\b/i,
        size: 'ws', why: 'Keep the possible danger and the unaware person visible together so the audience can notice it first.' },
    { intent: /웃음|코미디|민망|환희|기쁨|해방|\b(comedy|amusement|embarrass\w*|joy|triumph|freedom)\b/i, cue: /전신|발걸음|넘어|달려|춤|\b(trips?|falls?|runs?|danc\w*|feet|whole body)\b/i,
        size: 'fs', why: 'Keep the feet and the outcome of the movement in view. A face crop loses the physical payoff.' },
    { intent: /분노|위압|대립|갈등|\b(anger|angry|rage|intimidat\w*|conflict)\b/i, cue: /다가|물러|뒤로|걸음|\b(steps?|advances?|backs away|recoils?)\b/i,
        size: 'mfs', why: 'Keep the change of stance and distance legible before isolating the reaction.' },
    { intent: fear, cue: /손끝|초침|동공|땀방울|\b(fingertip|second hand|pupil|bead of sweat)\b/i,
        size: 'ecu', why: 'Isolate the minute change that sustains anticipation. It would disappear in a wider view.' },
    { intent: /설렘|친밀|사랑|신뢰|긴장|갈등|위험|\b(love|trust|intima\w*|tension|conflict|danger)\b/i, cue: /두 사람|두 인물|둘이|\b(both (people|characters|riders|actors)|the pair|each other|between them)\b/i,
        size: 'ms', why: 'Hold both people and their gestures together so the audience can compare their reactions.' },
    { intent: /안도|안심|설렘|망설|수치|죄책|\b(relief|relieved|hesitat\w*|shame|guilt|longing)\b/i, cue: /어깨|숨|호흡|고개|시선|\b(shoulders?|breath\w*|exhale\w*|gaze|head)\b/i,
        size: 'mcu', why: 'Read the expression and the release or hesitation in the upper body together. A tighter crop loses the posture.' },
    ...[fear, loss, /분노|사랑|충격|경악|결심|\b(anger|love|shock\w*|resolve|determination)\b/i].map(intent => ({ intent, cue: face,
        size: 'cu', why: 'Let the audience read the change in expression. A wider shot would make that reaction harder to see.' })),
];
const excludedCue = /\b(no|not|never|without|hidden|unseen|off[- ]screen|out of frame|outside the frame)\b|않|없|숨겨|화면 밖|프레임 밖/i;
export function sizeFromIntent(plan, opening = '') {
    if (!plan.feel || !plan.info)
        return;
    // Avoid guessing from a negated cue or a future reveal. Prefer the actual opening
    // when the information line describes a change later in the same camera run.
    const cue = opening || plan.info;
    if ([plan.feel, plan.info, cue].some(s => excludedCue.test(stripQuotes(s))))
        return;
    const relevant = rules.filter(rule => rule.intent.test(plan.feel));
    const specified = relevant.filter(rule => rule.cue.test(plan.info));
    const matches = (specified.length ? specified : relevant).filter(rule => rule.cue.test(cue));
    if (!matches.length || matches.some(m => m.size !== matches[0].size))
        return;
    const { size, why } = matches[0];
    return { size, why };
}
const hurt = /서운|섭섭|실망|억울|상처|아쉬|미련|쓸쓸|의문|배신|후회|체념|씁쓸|먹먹|울컥|애잔|\b(hurt|disappoint\w*|wistful|pout\w*|resent\w*|doubt\w*|betray\w*|regret\w*|resign\w*|bittersweet|heartbroken)\b/i;
const shy = /수줍|부끄|쑥스|고백|설렘|설레|두근|다정|애틋|민망|어색|\b(shy\w*|bashful|blush\w*|confess\w*|tender\w*|flutter\w*|awkward\w*|embarrass\w*)\b/i;
const discovery = /발견|깨달|알아차|충격|놀라|경악|당황|당혹|오해|반대 방향|\b(discover\w*|realiz\w*|shock\w*|startl\w*|disbelief|misunderstand\w*|opposite direction)\b/i;
const pursuit = /초조|조급|다급|뒤따|따라가|쫓|\b(urgent|hurr\w*|follow\w*|chas\w*|anxious)\b/i;
const spatialCue = /반대 방향|방향|거리|복도|길|공간|멀어|멀리|빈자리|빈 의자|배경|뒤편|전경|\b(opposite direction|direction|distance|corridor|street|hallway|space|empty|apart|behind|background|across)\b/i;
const pureSpatialCue = /반대 방향|빈자리|빈 의자|텅 빈|멀어|멀리|전경과 배경|\b(opposite direction|empty|vacant|apart|dwarfed|across the (?:room|street|hall))\b/i;
const advisoryRules = [
    {
        intent: fear,
        cue: /배경|뒤편|뒤에서|뒷문|복도|\b(background|behind|doorway|corridor|hallway)\b/i,
        size: 'ws',
        angleHint: 'eye or elevated view with a clear sightline past the subject to the threat',
        moveHint: 'hold the two planes or reveal the threat with a restrained lateral move',
        depthHint: 'keep the person and the danger behind them sharp together',
        recommendedDepth: 'deep',
        recommendedAngles: ['eye', 'high'],
        why: 'Let the viewer spot the danger before the character does.',
    },
    {
        intent: /경외|압도|무력|\b(awe|overwhelmed|powerless\w*)\b/i,
        cue: /풍경|지평선|광활|거대|\b(vast|tiny|dwarfed|horizon|landscape)\b/i,
        size: 'els',
        angleHint: 'eye or slight low/high to accentuate the surrounding scale',
        moveHint: 'hold or slow drift so the expanse registers',
        depthHint: 'deep focus across figure and environment',
        recommendedDepth: 'deep',
        recommendedAngles: ['eye', 'low', 'high'],
        why: 'Keep a human reference against the full expanse so scale carries the emotion.',
    },
    {
        intent: loss,
        cue: /빈자리|빈 의자|텅 빈|혼자|홀로|\b(alone|empty|vacant|apart)\b/i,
        size: 'ws',
        angleHint: 'eye or high angle to expose surrounding emptiness',
        moveHint: 'static hold or slow pull-out to widen the void',
        depthHint: 'deep focus so the empty space reads clearly',
        recommendedDepth: 'deep',
        recommendedAngles: ['eye', 'high'],
        why: 'Show the empty space around the person; a tight crop hides the absence.',
    },
    {
        intent: discovery,
        cue: pureSpatialCue,
        size: 'ws',
        angleHint: 'eye or elevated angle that clarifies spatial orientation',
        moveHint: 'static hold or pan/track that connects subject and spatial cue',
        depthHint: 'deep focus across both the observer and the spatial evidence',
        recommendedDepth: 'deep',
        recommendedAngles: ['eye', 'high'],
        why: 'Keep the spatial relationship and direction legible before tightening onto a reaction.',
    },
    {
        intent: discovery,
        cue: spatialCue,
        excludeCue: face,
        size: 'ws',
        angleHint: 'eye or elevated angle that clarifies spatial orientation',
        moveHint: 'static hold or pan/track that connects subject and spatial cue',
        depthHint: 'deep focus across both the observer and the spatial evidence',
        recommendedDepth: 'deep',
        recommendedAngles: ['eye', 'high'],
        why: 'Keep the spatial relationship and direction legible before tightening onto a reaction.',
    },
    {
        intent: pursuit,
        cue: /뒤따|따라가|쫓|발걸음|달려|복도|길|\b(follow\w*|chas\w*|hurr\w*|steps?|runs?|corridor|street)\b/i,
        size: 'mfs',
        angleHint: 'eye or slight low angle following travel direction',
        moveHint: 'tracking or handheld follow matching the pace',
        depthHint: 'medium-deep focus keeping the gap between target and pursuer readable',
        recommendedDepth: 'deep',
        recommendedAngles: ['eye', 'low'],
        why: 'Keep stride, posture and closing distance legible; a static wide shot flattens urgency.',
    },
    {
        intent: /설렘|친밀|사랑|신뢰|갈등|위험|\b(love|trust|intima\w*|conflict|danger)\b/i,
        cue: /두 사람|두 인물|둘이|\b(both (people|characters|riders|actors)|the pair|each other|between them)\b/i,
        size: 'ms',
        angleHint: 'eye level for balanced relational footing',
        moveHint: 'static hold or subtle micro-move keeping both reactions readable',
        depthHint: 'keep both faces sharp across the action, or use a single plane if they share one',
        recommendedDepth: 'moderate',
        recommendedAngles: ['eye'],
        why: 'Hold both people and their shared space together so the audience can compare reactions.',
    },
    {
        intent: /안도|안심|오해|망설|수치|죄책|\b(relief|relieved|misunderstand\w*|hesitat\w*|shame|guilt|longing)\b/i,
        size: 'mcu',
        angleHint: 'eye level (or subtle high angle for vulnerability)',
        moveHint: 'static hold or gentle micro dolly-in on the emotional release',
        depthHint: 'shallow focus isolating face and shoulders from background clutter',
        recommendedDepth: 'shallow',
        recommendedAngles: ['eye', 'high'],
        why: 'Keep expression and upper-body posture together so hesitation or relief reads clearly.',
    },
    {
        intent: shy,
        size: 'mcu',
        angleHint: 'eye level at an intimate distance (avoid detached wide framing)',
        moveHint: 'static hold or slow micro push-in as the line lands',
        depthHint: 'keep the expression and the accompanying gesture readable together',
        recommendedDepth: 'moderate',
        recommendedAngles: ['eye'],
        why: 'Shyness and confession depend on subtle eye, mouth and shoulder cues lost in medium-full or wide crops.',
    },
    {
        intent: hurt,
        size: 'mcu',
        angleHint: 'eye or subtle high angle to convey vulnerability/isolation',
        moveHint: 'static hold or gentle dolly-in/dolly-out matching emotional withdrawal',
        depthHint: 'shallow focus isolating the expression while keeping context softly legible',
        recommendedDepth: 'shallow',
        recommendedAngles: ['eye', 'high'],
        why: 'Disappointment, hurt and doubt live in facial expression and posture; a wider crop dilutes them.',
    },
    {
        intent: /충격|경악|당황|당혹|분노|결심|\b(shock\w*|startl\w*|disbelief|anger|angry|resolve|determination)\b/i,
        size: 'cu',
        angleHint: 'eye, subtle low (resolve/anger) or high/dutch (shock/disorientation)',
        moveHint: 'crisp static impact or motivated push-in onto the turning reaction',
        depthHint: 'shallow focus locking attention onto eyes and brow',
        recommendedDepth: 'shallow',
        recommendedAngles: ['eye', 'low', 'high', 'dutch'],
        why: 'Sharp emotional turns need a tight frame so the facial shift registers immediately.',
    },
    {
        intent: fear,
        size: 'cu',
        angleHint: 'eye, high or subtle dutch angle supporting tension',
        moveHint: 'static tension hold or slow creeping dolly-in',
        depthHint: 'shallow focus (or rack focus when revealing a threat plane)',
        recommendedDepth: 'shallow',
        recommendedAngles: ['eye', 'high', 'dutch'],
        why: 'Keep facial tension readable unless a background threat explicitly requires wider staging.',
    },
    {
        intent: loss,
        size: 'mcu',
        angleHint: 'eye or subtle high angle supporting empathy',
        moveHint: 'held frame or slow pull-back',
        depthHint: 'shallow focus keeping expression legible',
        recommendedDepth: 'shallow',
        recommendedAngles: ['eye', 'high'],
        why: 'Keep facial grief legible unless surrounding emptiness is the primary visual cue.',
    },
];
// Evaluate a simultaneous visual cue independently of size and emotion. Never
// infer distances from the number of people or from depth.reads.
const laterCue = /나중|이후|차례로|뒤늦게|옮긴|그다음|다음에|\b(then|later|after|until|before|eventually|rack focus|in turn)\b/i;
const gesture = /(?:손(?!님|해|실|가락질)|주먹|악수)|\b(hands?|fingers?|palm|fist|handshake|gesture)\b/i;
const expression = /웃음|입꼬리|눈매|눈동자|\b(smil(?:e[sd]?|ing)|grin\w*|frown\w*)\b/i;
const sharedPlane = /같은 (?:거리|초점면)|나란히|\b(same (?:distance|plane)|side by side)\b/i;
const simultaneous = /동시에|함께|한꺼번에|한 화면|같이|\b(both|together|simultaneously|at once|while)\b/i;
const separateDistances = /전경.{0,40}배경|앞쪽.{0,40}뒤쪽|서로 다른 거리|\b(foreground.{0,60}background|different distances)\b/i;
const farCue = /배경|뒤편|뒤에서|멀리|\b(background|behind|far away)\b/i;
function focusEvidence(plan, opening) {
    const cues = [plan.info, plan.why, opening].flatMap(value => stripQuotes(value ?? '').split(/[.!?。;\n]+/))
        .filter(clause => !excludedCue.test(clause) && !laterCue.test(clause));
    const same = cues.some(c => sharedPlane.test(c));
    const layered = cues.some(c => separateDistances.test(c) || (simultaneous.test(c) && farCue.test(c)));
    const action = cues.some(c => {
        if (!gesture.test(c))
            return false;
        // In "they face each other" the verb describes orientation.
        const visible = c.replace(/\bface\s+(?:each other|one another|(?:the )?(?:camera|door|window|wall)|(?:screen )?(?:left|right))\b/gi, '');
        return face.test(visible) || expression.test(visible);
    });
    return { same, layered, action };
}
// An emotion or a crop alone cannot justify an optical effect. These suggestions
// describe a possible reading of the shot and never populate the shot plan.
function selectiveDepth(plan, opening) {
    const feel = stripQuotes(plan.feel ?? '');
    const info = stripQuotes(plan.info ?? '');
    const start = stripQuotes(opening || info);
    if (plan.depth?.mode === 'none' || sharedPlane.test(info) || sharedPlane.test(start))
        return {};
    const reaction = (s) => face.test(s) || expression.test(s);
    const distant = (s) => farCue.test(s) || /문간|출입구|문쪽|문 앞|문가|\bdoorway\b/i.test(s);
    const audienceFirst = /(?:관객|시청자).{0,12}먼저|\b(?:viewer|audience)\b.{0,32}\b(?:first|before)\b/i.test(info);
    if ((fear.test(feel) || discovery.test(feel)) && reaction(start) && reaction(info) && distant(info) &&
        /(?:눈빛|표정|얼굴|시선|\b(?:eyes|face|gaze)\b).{0,48}(?:그때|순간|소리에|돌리자|그다음|\b(?:then|when|on the cue)\b).{0,48}(?:배경|뒤편|문간|문가|문 앞|\b(?:doorway|background|behind)\b)/i.test(info) && !audienceFirst)
        return { recommendedDepth: 'rack', depthHint: 'For shared discovery, consider shifting from the reaction to the distant cue on the turn or sound. Check the two distances and landing time first.' };
    // "Before the character" can describe an early warning. Never promote a later reveal.
    if (laterCue.test(audienceFirst ? info.replace(/\bbefore\b/i, '') : info))
        return {};
    if (fear.test(feel) && audienceFirst && distant(info) && distant(start))
        return { recommendedDepth: 'deep', depthHint: 'For suspense, let the viewer see the distant threat and the unaware character at once.' };
    if (loss.test(feel) && /빈자리|빈 의자|\b(?:empty|vacant) (?:seat|chair)\b/i.test(info) &&
        distant(info) && distant(start) && simultaneous.test(info))
        return { recommendedDepth: 'deep', depthHint: 'Let the viewer feel the absence by holding the person and the distant empty seat in focus together.' };
    if ((shy.test(feel) || hurt.test(feel)) && simultaneous.test(info) && focusEvidence({ info }, '').action &&
        gesture.test(start) && reaction(start))
        return { recommendedDepth: 'moderate', depthHint: 'Keep the gesture and expression readable together if the tension depends on their contrast at different distances.' };
    if ((loss.test(feel) || shy.test(feel) || hurt.test(feel) || /친밀|\bintima\w*/i.test(feel)) &&
        reaction(start) && reaction(info) && !simultaneous.test(info) && !distant(info) &&
        /(?:눈빛|표정|얼굴|눈물|입술|미소)(?:에|을|이)?만|\bonly (?:\w+ ){0,2}(?:eyes|expression|face|tears|smile)\b/i.test(info))
        return { recommendedDepth: 'shallow', depthHint: 'Consider isolating the small reaction to bring the viewer into the character’s experience. Preserve any competing story cue.' };
    return {};
}
export function directingFromIntent(plan, opening = '') {
    if (!plan?.feel || !plan.info)
        return;
    const hint = openingHint(plan, opening);
    if (!hint)
        return;
    if (plan.techniques?.some(t => t.id === 'camera.rack-focus'))
        return { ...hint, recommendedDepth: 'rack', depthHint: 'Keep the opening plane sharp until the cue, then settle on the receiving detail.' };
    if (!plan.depth || plan.depth.mode === 'none') {
        const { depthHint, recommendedDepth, ...framing } = hint;
        return { ...framing, ...selectiveDepth(plan, opening) };
    }
    const evidence = focusEvidence(plan, opening);
    if (evidence.layered)
        return { ...hint, recommendedDepth: 'deep', depthHint: 'Keep the near and far clues sharp together.' };
    if (evidence.action && !evidence.same)
        return { ...hint, recommendedDepth: 'moderate', depthHint: 'Keep the expression and gesturing hand crisp together throughout the movement.' };
    return hint;
}
function openingHint(plan, opening = '') {
    if (!plan?.feel || !plan.info)
        return;
    const exact = sizeFromIntent(plan, opening);
    const feelText = stripQuotes(plan.feel);
    const infoText = stripQuotes(plan.info);
    const cueText = stripQuotes(opening || plan.info);
    if ([feelText, infoText, cueText].some(s => excludedCue.test(s)))
        return;
    const base = advisoryRules.find(rule => rule.intent.test(feelText) &&
        (!rule.cue || rule.cue.test(infoText) || rule.cue.test(cueText)) &&
        (!rule.excludeCue || (!rule.excludeCue.test(infoText) && !rule.excludeCue.test(cueText))));
    if (exact) {
        const matched = base?.size === exact.size ? base : undefined;
        const defaultDepth = TIGHT_SCALES.has(exact.size) ? 'shallow' : 'moderate';
        return {
            size: exact.size,
            angleHint: matched?.angleHint ?? 'choose angle from power/vulnerability and visual evidence',
            moveHint: matched?.moveHint ?? 'hold when performance carries the beat, or motivate a single move on the cue',
            depthHint: matched?.depthHint ?? (defaultDepth === 'shallow'
                ? 'shallow focus isolating the primary cue' : 'moderate focus keeping the action readable'),
            recommendedDepth: matched?.recommendedDepth ?? defaultDepth,
            ...(matched?.recommendedAngles ? { recommendedAngles: matched.recommendedAngles } : {}),
            why: exact.why,
        };
    }
    if (!base)
        return;
    const { size, angleHint, moveHint, depthHint, recommendedDepth, recommendedAngles, why } = base;
    return {
        size,
        angleHint,
        moveHint,
        depthHint,
        ...(recommendedDepth ? { recommendedDepth } : {}),
        ...(recommendedAngles ? { recommendedAngles } : {}),
        why,
    };
}
export function isComposition(card, guide) {
    return guide.referenceUse !== 'pose' &&
        !card.moments?.some(m => m.referenceUse === 'pose' && guide.momentIds?.includes(m.id));
}
const openingScale = (marks, card) => marks?.find(g => isComposition(card ?? {}, g) && (g.cameraAnchor === 'start' || g.triggers?.includes('opening')))?.framing?.size;
// A landing describes its own frame. Match longer crop names before "close-up".
export function cropScale(crop) {
    if (!crop)
        return;
    // A negative boundary may qualify an otherwise explicit crop ("cu, hands out of frame").
    crop = crop.split(/\b(?:without|excluding|but not|with no)\b/i)[0];
    const clauses = crop.split(/[,;.(\[–—]|\s+-\s+/);
    const excluded = clauses.findIndex(clause => excludedCue.test(clause));
    if (excluded >= 0)
        crop = clauses.slice(0, excluded).join(' ');
    const code = crop.toLowerCase().match(/\b(els|ls|ws|fs|mfs|ms|mcu|cu|choker|ecu)\b/)?.[1];
    if (code)
        return code;
    if (/\bextreme[- ]close[- ]?up\b/i.test(crop))
        return 'ecu';
    if (/\b(?:tight|big)[- ]close[- ]?up\b/i.test(crop))
        return 'choker';
    if (/\b(?:medium[- ]close[- ]?up|chest[- ]up)\b/i.test(crop))
        return 'mcu';
    if (/\b(?:close[- ]?up|face only|forehead to chin)\b/i.test(crop))
        return 'cu';
    if (/\b(?:medium[- ]full(?: shot)?|knees?[- ]up)\b/i.test(crop))
        return 'mfs';
    if (/\b(?:medium shot|waist[- ]up)\b/i.test(crop))
        return 'ms';
    if (/\b(?:full[- ](?:body|length|shot)|head[- ]to[- ]toe)\b/i.test(crop))
        return 'fs';
    if (/\bextreme[- ](?:wide|long) shot\b/i.test(crop))
        return 'els';
    if (/\b(?:wide|long) shot\b/i.test(crop))
        return 'ws';
}
export const scaleContrast = /거대|괴수|거인|절벽|초고층|발밑|수백\s*미터|까마득|\b(giant|coloss\w*|kaiju|titan|towering|cliff|skyscraper|abyss|dwarfed|hundreds?\s+of\s+meters?)\b/i;
// Interval action can omit picture-beat phases. Only an actual movement cue
// turns an unphased moment into a physical decision inside such a scene.
export function physicalInterval(kind, visible) {
    return !!kind && ['noncontact', 'solo', 'sustained', 'ensemble'].includes(kind) &&
        /피한|피하|스친|도약|디딤|착지|붙잡|몸싸움|대형|\b(?:dodg\w*|evad\w*|duck(?:s|ing)?|miss(?:es|ing)?|leap\w*|jump\w*|land(?:s|ing)?|kick\w*|pivot\w*|skid\w*|grip\w*|grappl\w*|formation|in unison)\b/i.test(visible);
}
export function physicalOpening(plan, opening, phase, kind) {
    if (kind === 'stillness' || plan?.cutRole ||
        (phase !== 'start' && phase !== 'change' && (phase || !physicalInterval(kind, opening))))
        return;
    const cue = kind === 'solo' ? 'the subject’s balance, support and path'
        : kind === 'noncontact' ? 'the gap and closest approach without contact'
            : kind === 'sustained' ? 'the changing grip and continuing leverage'
                : kind === 'ensemble' ? 'the group spacing and simultaneous responses'
                    : 'the approach, point of contact and physical cause';
    return {
        size: kind === 'ensemble' || scaleContrast.test(opening) ? 'ws' : 'fs',
        angleHint: 'choose a clear side or three-quarter view that separates the silhouettes and shows ' + cue,
        moveHint: 'hold or track along the action axis without losing ' + cue,
        ...(plan?.depth && plan.depth.mode !== 'none' ? {
            depthHint: 'keep the active subjects and spatial landmarks legible across the required planes',
            recommendedDepth: 'deep',
        } : {}),
        why: 'Keep ' + cue + ' legible before tightening onto a reaction.',
    };
}
// Once the author fixes a view, changing the crop requires a coordinated view edit.
export function applyIntentSize(plan, old, opening, guides, scene, moments = old?.moments) {
    if (plan.autoSize && old?.shot && plan.size === old.shot.size && plan.why === old.shot.why) {
        delete plan.size;
        delete plan.why;
    }
    delete plan.autoSize;
    if (plan.size || !plan.feel || !plan.info)
        return;
    const pinned = openingScale(guides, { moments });
    const key = moments?.[0]?.beatKey ?? old?.pictureBeat;
    const phase = scene?.pictureBeats?.find(b => b.key === key)?.action?.phase;
    const choice = physicalOpening(plan, opening ?? '', phase, scene?.videoDirection?.actionKind) ?? sizeFromIntent(plan, opening);
    if (pinned)
        plan.size = pinned;
    if (choice && (!pinned || pinned === choice.size)) {
        plan.size = choice.size;
        if (!pinned && !plan.why)
            plan.autoSize = true;
        plan.why ??= choice.why;
    }
}
// Emotion families used strictly to detect contrasting emotional shifts inside a single shot.
const EMOTION_POLES = [
    ['warm', /설렘|설레|기대|기쁨|환희|행복|안도|안심|수줍|따뜻|희망|미소|다정|친밀|hy vọng|hào hứng|\b(excit\w*|expect\w*|anticipat\w*|joy\w*|happy|happiness|relief|relieved|warm\w*|hope|hopeful|shy\w*|tender\w*|fond\w*|vui)\b/iu],
    ['shock', /충격|경악|놀라|당황|당혹|얼어붙|배신|절망|공포|두려|불안|초조|긴장|호러|공황|hoảng sợ|lo lắng|sốc|\b(shock\w*|stun\w*|startl\w*|disbelief|panic\w*|dread|fear(?:ful|ing|s)?|terror|anxious|anxiety|alarm\w*)\b/iu],
    ['hurt', /서운|섭섭|실망|슬픔|슬프|상처|분노|화남|억울|오해|의문|배신감|후회|체념|씁쓸|먹먹|민망|어색|thất vọng|buồn|\b(hurt|disappoint\w*|sad\w*|grief|anger|angry|rage|misunderstand\w*|doubt\w*|betray\w*|regret\w*|resign\w*|awkward\w*|embarrass\w*)\b/iu],
];
const NEGATED_SHIFT = /\b(never|no|not|without)\s+(?:comes?|arrives?|turns?|shifts?|becomes?|happens?)\b|오지\s*않|바뀌지\s*않|변하지\s*않/iu;
const PIVOT_REVERSAL = /반전|급변|전환|무너지|얼어붙|\b(turns?\s+(?:into|to)|shifts?\s+(?:into|to)|gives?\s+way\s+to|breaks?\s+into|snaps?\s+into)\b/iu;
function polesIn(text) {
    const clean = stripQuotes(text);
    return EMOTION_POLES.filter(([, re]) => re.test(clean)).map(([name]) => name);
}
function hasEmotionalShift(feel) {
    const clean = stripQuotes(feel);
    if (!clean.trim() || NEGATED_SHIFT.test(clean))
        return false;
    // Explicit arrow/from-to transition where BOTH sides carry distinct emotional poles.
    const arrowMatch = clean.match(/(.+?)(?:→|->|에서\s+|에서(?=\S)|\bto\b|\bsang\b)(.+)/iu);
    if (arrowMatch) {
        const left = arrowMatch[1].replace(/^\s*(?:from|từ)\s+/iu, '');
        const right = arrowMatch[2];
        const leftPoles = polesIn(left);
        const rightPoles = polesIn(right);
        if (leftPoles.length && rightPoles.length && rightPoles.some(p => !leftPoles.includes(p)))
            return true;
    }
    const allPoles = polesIn(clean);
    if (allPoles.length >= 2 && (PIVOT_REVERSAL.test(clean) || /→|->|\bfrom\b.+\bto\b|\btừ\b.+\bsang\b/iu.test(clean))) {
        return true;
    }
    return false;
}
export function emotionShiftAdvice(card, isV2 = false) {
    const p = card.shot;
    if (!p?.feel)
        return [];
    const advice = [];
    const shiftInFeel = hasEmotionalShift(p.feel);
    const momentTexts = (card.moments ?? []).map(m => [m.visible, m.actionCue?.response, m.actionCue?.consequence].filter(Boolean).join(' '));
    const firstPoles = momentTexts.length >= 2 ? polesIn(momentTexts[0]) : [];
    const laterPoles = momentTexts.length >= 2 ? polesIn(momentTexts.slice(1).join(' ')) : [];
    const shiftInMoments = firstPoles.length > 0 && laterPoles.some(pole => !firstPoles.includes(pole));
    if (!shiftInFeel && !shiftInMoments)
        return advice;
    const isWide = !p.size || WIDE_SCALES.has(p.size);
    const isStatic = !p.cameraWork || p.cameraWork.technique === 'camera.static';
    const marks = card.visual?.guideFrames ?? [];
    const endGuide = marks.find(g => g.cameraAnchor === 'end' && isComposition(card, g));
    const endSize = endGuide?.referenceUse === 'pose' ? undefined : endGuide?.framing?.size;
    const tightLanding = Boolean((endSize && (TIGHT_SCALES.has(endSize) || endSize === 'mcu')) ||
        ['cu', 'mcu', 'choker', 'ecu'].includes(cropScale(p.landing?.crop) ?? ''));
    if (p.cutRole === 'reaction' || (!isStatic && tightLanding) || (!isWide && (!isStatic || tightLanding)))
        return advice;
    const contractNote = isV2
        ? ' On v2 boards, test co-staging in this continuous shot first; preserve a justified short cut with boundaryBefore.kind "editorial_cut" or "setup_cut" plus a specific keepCutReason naming what the shared view hides or makes unreadable, restaged via shot_composition_preview without duplicating beats or lines (save new shot feel/info first).'
        : '';
    advice.push(`Emotional shift detected in "${p.feel}" while staged as ${p.size ?? 'unspecified'}/${p.cameraWork?.technique ?? 'unspecified'}. ` +
        'First test staging the cause and turning expression together in this continuous run (closer shared framing, motivated camera move/reframe or tight landing) before splitting a reaction cut (cutRole: "reaction").' + contractNote);
    return advice;
}
// Use compound/word-safe patterns: avoid bare "손" (matches "손님") and bare "watch" (verb).
const NARRATIVE_DETAILS = [
    { label: 'bracelet', detect: /팔찌|\bbracelets?\b/i, covered: /팔찌|\bbracelets?\b/i },
    { label: 'wrist', detect: /손목|\bwrists?\b/i, covered: /손목|팔찌|\b(wrists?|bracelets?)\b/i },
    { label: 'ring/necklace', detect: /반지|목걸이|\b(rings?|necklaces?|pendants?)\b/i, covered: /반지|목걸이|\b(rings?|necklaces?|pendants?)\b/i },
    { label: 'hand/fingers', detect: /손가락|손끝|손등|손바닥|두\s*손|한\s*손|손을|손이|손에|손의|손으로|\b(fingertips?|fingers?|palms?|knuckles?|hands?)\b/i,
        covered: /손가락|손끝|손등|손바닥|손목|손|\b(fingertips?|fingers?|palms?|knuckles?|hands?|wrists?)\b/i },
    { label: 'lips', detect: /입술|\blips?\b/i, covered: /입술|입가|\b(lips?|mouth)\b/i },
    { label: 'tears/eyes', detect: /눈물|동공|눈가|\b(tears?|pupils?)\b/i, covered: /눈물|동공|눈가|눈빛|눈|\b(tears?|pupils?|eyes?)\b/i },
    { label: 'note/letter', detect: /쪽지|메모|편지|\b(notes?|letters?|envelopes?)\b/i, covered: /쪽지|메모|편지|\b(notes?|letters?|envelopes?)\b/i },
    { label: 'phone/screen', detect: /휴대폰\s*화면|스마트폰\s*화면|핸드폰\s*화면|문자\s*화면|\b(phone\s*screen|text\s*message|screen\s*display)\b/i,
        covered: /화면|휴대폰|스마트폰|핸드폰|문자|\b(screen|phone|message|display)\b/i },
    { label: 'key', detect: /열쇠|\bkeys?\b/i, covered: /열쇠|\bkeys?\b/i },
    { label: 'wristwatch/clock', detect: /손목시계|시계\s*바늘|초침|\b(wristwatches?|pocket\s*watches?|second\s*hand|clock\s*face)\b/i,
        covered: /시계|초침|\b(watches?|clocks?|second\s*hand)\b/i },
];
function detailCoveredByFraming(card, spec) {
    const p = card.shot;
    const view = card.visual?.camera?.view;
    const marks = card.visual?.guideFrames ?? [];
    const viewText = [view?.subject, view?.crop].filter(Boolean).join(' ');
    const evidenceText = marks.map(g => [
        g.picture,
        g.imageDirection?.evidence,
    ].filter(Boolean).join(' ')).join(' ');
    const landingText = [p?.landing?.subject, p?.landing?.crop].filter(Boolean).join(' ');
    // Explicit insert role covers the detail when its view/evidence names that detail (or no competing subject is specified).
    if (p?.cutRole === 'insert') {
        const explicit = [viewText, evidenceText, landingText].filter(Boolean).join(' ');
        return !explicit || spec.covered.test(explicit);
    }
    // A tight shot (cu/choker/ecu) covers the detail ONLY when the detail itself is framed in view/evidence (not e.g. lips ECU for a bracelet).
    if (p?.size && TIGHT_SCALES.has(p.size)) {
        if (view?.subjectType && ['object', 'detail'].includes(view.subjectType) && spec.covered.test(viewText))
            return true;
        if (spec.covered.test(viewText))
            return true;
        if (!viewText && spec.covered.test(evidenceText))
            return true;
    }
    // A tight guideFrame or landing covers the detail only when it explicitly names THAT detail tightly AND respects readable intervals.
    const tightGuideCovers = marks.some(g => {
        if (g.referenceUse === 'pose')
            return false;
        const gSize = g.framing?.size;
        if (!gSize || !TIGHT_SCALES.has(gSize))
            return false;
        const text = [g.picture, g.imageDirection?.evidence].filter(Boolean).join(' ');
        if (!spec.covered.test(text))
            return false;
        const linked = (card.moments ?? []).filter(m => g.momentIds?.includes(m.id));
        if (linked.some(m => m.requiresRead && !m.readWindow))
            return false;
        return true;
    });
    if (tightGuideCovers)
        return true;
    if (p?.landing && /\b(cu|ecu|choker|close[- ]?up|insert)\b/i.test(p.landing.crop ?? '') && spec.covered.test(landingText)) {
        return true;
    }
    return false;
}
export function insertDetailAdvice(card, isV2 = false) {
    const p = card.shot;
    const searchPool = [
        p?.info,
        ...(card.moments ?? []).flatMap(m => [m.visible, m.actionCue?.response, m.actionCue?.consequence]),
        ...(card.visual?.guideFrames ?? []).map(g => g.imageDirection?.evidence),
        ...(Array.isArray(card.visual?.props) ? card.visual.props : []),
    ].filter((v) => typeof v === 'string' && v.trim().length > 0).join(' ');
    if (!searchPool)
        return [];
    const missing = [];
    for (const spec of NARRATIVE_DETAILS) {
        if (!spec.detect.test(searchPool))
            continue;
        if (detailCoveredByFraming(card, spec))
            continue;
        missing.push(spec.label);
    }
    if (!missing.length)
        return [];
    const contractNote = isV2
        ? ' On v2 boards, test co-staging in this continuous shot first; preserve a justified short insert with boundaryBefore.kind "editorial_cut" or "setup_cut" plus keepCutReason naming what the shared view hides or cannot keep legible, restaged via shot_composition_preview without duplicating beats or lines (save new shot feel/info first).'
        : '';
    return [
        `Narrative detail (${missing.join(', ')}) appears in info/moments/props, but ${p?.size ?? 'current'} framing does not isolate it clearly. ` +
            'First test foreground framing, rack focus or a tight continuous landing/guide with readable timing before splitting a dedicated insert cut (cutRole: "insert", tight cu/ecu).' + contractNote,
    ];
}
export function depthIntentFindings(card, opening = '', hint = directingFromIntent(card.shot, opening)) {
    const p = card.shot;
    if (!p?.depth || !p.info || p.cutRole === 'insert' || p.techniques?.some(t => t.id === 'camera.rack-focus'))
        return [];
    const depth = p.depth;
    const findings = [];
    const evidence = focusEvidence(p, opening);
    const info = stripQuotes(p.info);
    const spatial = hint?.recommendedDepth === 'deep' && !excludedCue.test(info) && !laterCue.test(info) &&
        (pureSpatialCue.test(info) || farCue.test(info));
    if (depth.mode === 'shallow' && (evidence.layered || spatial)) {
        findings.push({
            consequential: true,
            message: 'Shallow focus conflicts with simultaneous spatial evidence. Keep the required near and far details sharp or motivate a camera.rack-focus shift.',
        });
    }
    else if (depth.mode === 'shallow' && evidence.action && !evidence.same && !sharedPlane.test(depth.reason ?? '') && !sharedPlane.test(depth.focus ?? '')) {
        findings.push({
            consequential: true,
            message: 'The expression and hand gesture must read together. Use moderate depth across the action or explain how a single plane keeps both sharp.',
        });
    }
    else if (hint?.recommendedDepth === 'shallow' &&
        !evidence.action && !evidence.layered &&
        p.size &&
        (TIGHT_SCALES.has(p.size) || p.size === 'mcu') &&
        depth.mode === 'deep' &&
        !(Array.isArray(depth.planes) && depth.planes.length >= 2 && depth.reason?.trim())) {
        findings.push({
            consequential: false,
            message: `Deep focus on an intimate ${p.size} reaction keeps background detail competing with the primary expression; prefer shallow focus (${hint.depthHint}) or explain the required second plane in depth.reason.`,
        });
    }
    if (typeof depth.focus === 'string' && (depth.focus.length >= 10 || /다[.!?]?$/.test(depth.focus)) &&
        [card.title, card.summary, p.info, opening].some(text => typeof text === 'string' && text.trim() === depth.focus?.trim()))
        findings.push({ consequential: false, message: 'The focus repeats a title or action. Check that it identifies a visible detail at this instant.' });
    return findings;
}
export function sizeIntentFindings(card) {
    const p = card.shot;
    if (!p?.feel || !p.info)
        return [];
    const findings = [];
    const marks = card.visual?.guideFrames ?? [];
    const start = openingScale(marks, card);
    const endGuide = marks.find(g => g.cameraAnchor === 'end' && isComposition(card, g));
    const end = endGuide?.framing?.size;
    if (!p.size || !p.why) {
        findings.push({
            consequential: false,
            message: 'Choose an opening size from feel and info. Explain in why what the alternative would hide or reveal too soon.',
        });
    }
    if (start && p.size && (start === 'ls' ? 'ws' : start) !== (p.size === 'ls' ? 'ws' : p.size)) {
        findings.push({
            consequential: true,
            message: 'Opening guide ' + start + ' differs from shot size ' + p.size + '. Check the first visible cue.',
        });
    }
    if (end && p.size && end !== p.size && p.cameraWork?.technique === 'camera.static') {
        findings.push({
            consequential: false,
            message: 'Check that subject movement within the hold accounts for the change from ' + p.size + ' to ' + end + '.',
        });
    }
    if (p.size && Object.hasOwn(SCALE_RANK, p.size)) {
        const opening = card.moments?.[0]?.visible ?? '';
        const hint = directingFromIntent(p, opening);
        if (hint && Object.hasOwn(SCALE_RANK, hint.size)) {
            const actualRank = SCALE_RANK[p.size];
            const hintRank = SCALE_RANK[hint.size];
            const landingSize = cropScale(p.landing?.crop);
            const closeRank = end && Object.hasOwn(SCALE_RANK, end)
                ? SCALE_RANK[end]
                : landingSize && Object.hasOwn(SCALE_RANK, landingSize)
                    ? SCALE_RANK[landingSize]
                    : undefined;
            const bridgedByEnd = closeRank !== undefined && Math.abs(closeRank - hintRank) <= 1 && p.cameraWork?.technique !== 'camera.static';
            if (Math.abs(actualRank - hintRank) >= 2 && !bridgedByEnd) {
                const dir = actualRank < hintRank ? 'wider' : 'closer';
                findings.push({
                    consequential: true,
                    message: `Shot size ${p.size} is ${dir} than feel/info suggests (${hint.size}). ` +
                        `Confirm why ${p.size} keeps the cue legible, or align size (${hint.size}), angle (${hint.angleHint}), and movement (${hint.moveHint}) together.`,
                });
            }
        }
    }
    return findings;
}
export function sizeAdvice(card) {
    return sizeIntentFindings(card).map(f => f.message);
}
