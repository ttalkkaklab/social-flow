/*
 * structure-contract.js — the sequence → scene → shot contract (`window.STRUCTURE`).
 *
 * One home for the three grammar units, read by check-scenes.js (node), the approval page
 * (browser) and the MCP server (createRequire at runtime), the way render-routing.js and
 * production-mode.js are shared. No clocks, no I/O.
 *
 *   window.STRUCTURE = {
 *     version: "structure-v1",
 *     sequences: [{ id, title, purpose, question, payoff, scenes: [no, …] }],
 *     scenes:    [{ no, place, time, event, charge: { open, close }, turn, out }]
 *   };
 *
 * `SCENES[]` stays flat — produce reads it by index. Each shot points at its scene with
 * `scene`; `sceneSlug` ("place / time") and `sequence` (the owning sequence's title, written
 * only when the board has two or more sequences) are derived by `sync()` and only checked here.
 *
 * Why these fields, in one line each (scenes-schema.md §structure has the long form and the
 * cut test — a scene breaks when the place changes, the time breaks, or the value turned and a
 * second event begins; never for a slide, a chart or a new subject):
 *   sequence.purpose   — one purpose per sequence, written as its tension (Frank Daniel: a
 *                        sequence is a mini-movie with its own question and resolution)
 *   sequence.question  — the question the sequence's later scenes hold open; `payoff` names
 *                        the scene where the answer completes (never the first)
 *   scene.place/time   — the slugline: one place, one continuous stretch of time (a span for a
 *                        repeated action); an explanation screen is a shot of the story scene
 *   scene.event        — the one thing that happens — one subject, one verb, on screen
 *   scene.charge       — the value at the open and at the close; equal at both ends is a
 *                        nonevent (McKee) unless the close goes deeper ("++" / "--")
 *   scene.turn         — the value that flipped, in other words than the event
 *   scene.out          — the last sentence the scene's last shot says, verbatim — the one that
 *                        forces a "그런데" or "그래서" into the next scene (scenario-craft §13);
 *                        on the last scene, the hand-back to the cover
 */
(function (root) {
  'use strict';

  const VERSION = 'structure-v1';
  const CHARGES_OPEN = ['+', '-'];
  const CHARGES_CLOSE = ['+', '-', '++', '--'];
  const SIZES = ['els', 'ls', 'ws', 'fs', 'mfs', 'ms', 'mcu', 'cu', 'choker', 'ecu', 'insert',
                 'two', 'three', 'ots', 'pov', 'back', 'cutaway', 'reaction'];
  const ANGLES = ['eye', 'shoulder', 'hip', 'knee', 'ground', 'low', 'worm', 'high', 'bird', 'overhead', 'dutch', 'over'];
  function validateRollDeg(value) {
    if (value === undefined) return null;
    if (typeof value !== 'number' || !Number.isFinite(value)) return 'rollDeg must be a finite number';
    if (Math.abs(value) < 0.5 || Math.abs(value) > 35) return 'rollDeg must be between -35 and 35 with magnitude at least 0.5';
    return null;
  }
  const TYPES = ['cover', 'hooking', 'points', 'quote', 'broll', 'outro'];
  const BEATS = ['hook', 'hooking', 'drip', 'result', 'body', 'turn', 'cta'];
  const INFO_TYPES = ['other', 'timeline', 'statistic', 'principle'];
  const SHARE_TYPES = ['fact', 'verdict', 'line', 'checklist', 'none'];
  const HOOK_TYPES = ['fear', 'empathy', 'curiosity', 'spoiler'];
  const HOOK_FORMS = ['paradox', 'gap', 'payoff', 'identify', 'number', 'secret'];
  const ARCS = ['answer-first', 'story'];
  const RENDER_MODES = ['motion_html', 'still_camera', 'character_html', 'object_html', 'data_graph', 'generated_video', 'editorial_html', 'stock_video'];
  const LINE_CROSSING_METHODS = ['camera_move', 'subject_move', 'neutral', 'intentional'];
  const MOVING_JOIN_SECONDS = {jcut:.24, dissolve:.40, iris:.40, blur:.40, zoom:.32, push:.32, whip:.24};
  const TRANSITION_RE = /^(jcut|cut|dissolve|dip|dip:white|iris|blur|zoom|push:(l2r|r2l|u2d|d2u)|whip:(l2r|r2l|u2d|d2u))$/;
  /* Shots that sit in the playback line and belong to a scene. broll is spliced by `after`
     and the outro is the shared asset — neither is a shot in a scene. */
  const PLACED = s => s && s.type !== 'broll' && s.type !== 'outro';

  const text = v => typeof v === 'string' && v.trim().length > 0;
  const posInt = v => Number.isInteger(v) && v > 0;
  const compact = v => String(v == null ? '' : v).replace(/\s+/g, '');
  const bare = v => compact(v).replace(/[\p{P}\p{S}]/gu, '');
  // Words match only inside one script: a Korean scene sentence and English performance text share none,
  // so a rule that compares them by wording has nothing to compare.
  const hangul = v => /[\uac00-\ud7a3]/.test(String(v || ''));
  const comparable = (a, b) => hangul(a) === hangul(b);
  const slugOf = sc => sc.place.trim() + ' / ' + sc.time.trim();
  /* A wide sets the place, a close pays the moment — coverage is one of each (directing-grammar §6.1–2).
     Coverage takes fs as a scene's wide (a whole body in its room still frames the place). */
  const WIDE = ['els', 'ls', 'ws', 'fs', 'mfs'];
  const CLOSE = ['mcu', 'cu', 'choker', 'ecu'];
  const SIZE_RANK = { els: 0, ls: 1, ws: 1, fs: 2, mfs: 3, ms: 4, mcu: 5, cu: 6, choker: 7, ecu: 8, insert: 8 };
  /* A place that names a picture — the scene is where the story is, the diagram is one of its shots. */
  const SCREEN_RE = /도해|그래픽|슬라이드|차트|그래프|도표|인포그래픽|diagram|slide|chart|graph|infographic/i;
  /* Predicates that say what the viewer learns, not what happens. */
  const SUMMARY_RE = /(드러난다|드러남|밝혀진다|밝혀짐|밝힌다|알게\s?된다|알려\s?준다|설명한다|설명된다|소개한다|정리한다|정리된다|보여\s?준다|보여진다|확인한다|확인된다|알아챈다|전달한다|말해\s?준다|제시한다|비교한다|비교된다|풀린다|해석한다|재해석한다|이해한다|깨닫는다|파악한다|짚는다|나타난다|짚어\s?본다|살펴본다|다룬다|잇는다|엮는다|연결한다|연결된다|실행한다|수행한다|진행한다|마무리한다|챙긴다|던진다|따라간다|훑는다|짚어\s?간다|밟아\s?간다|쫓는다|들여다본다|담는다|담아낸다|그린다|그려낸다|풀어낸다)[.!?…]*$/;
  /* A studio is a place only when the whole board lives there. */
  const STUDIO_RE = /스튜디오|studio/i;
  /* The sign of a feel — the lexicon is small on purpose; a word on neither list is neutral and skipped. */
  const NEG_RE = /불안|의아|당혹|당황|걱정|막막|두려|무서|허탈|조급|긴장|의심|체념|충격|답답|초조|겁|슬픔|슬프|짜증|분노|화남|경계|무거|씁쓸|혼란|아쉬|서운|억울|위기|절망|공포|찜찜|불편|불쾌|찝찝|막힘|위태|반대|거부|물러서지\s?않|가라앉지\s?않|짐을\s?더|무겁|쌓이|후회|손해|모자라|부족|고통|아픔|괴로|위험|허탈|막막|서러|설움|확실하지\s?않|확실치|모르겠|찜찜|머뭇|망설|찌뿌둥|멍함|멍하/;
  const POS_RE = /안심|안도|반가|짜릿|뭉클|뿌듯|든든|홀가분|상쾌|기대|희망|만족|확신|신기|통쾌|웃음|재미|감탄|이해|개운|따뜻|편안|후련|기쁨|기쁘|즐거|설렘|설레|자신감|해방|시원|감동|여유|느긋|담담|멀쩡|괜찮/;
  const signRaw = t => { if (NEG_RE.test(t) && !POS_RE.test(t)) return '-'; if (POS_RE.test(t) && !NEG_RE.test(t)) return '+'; return ''; };
  // A feel is "머리말 — 풀이": the head is the value, the tail explains it and may name the opposite pole.
  const signOf = v => { const t = String(v || ''); const head = t.split(/\s[—–-]\s|—/)[0]; return signRaw(head) || signRaw(t); };
  /* A span in the narration that a single-moment `time` does not cover. */
  const SPAN_RE = /내내|동안|마다|해마다|매일|매번|날마다|밤마다|주째|년째|달째|주간|년간/;
  const MOMENT_RE = /^(낮|밤|새벽|아침|저녁|오후|오전|정오|자정|한낮|해질녘|해 질 녘)(\s?\d{1,2}\s?시(\s?\d{1,2}\s?분)?)?$/;
  /* Two actions chained into one event. */
  // -고 is a connective unless the word is a noun that ends in 고 (냉장고 · 창고 · 광고 · 보고 · 참고 · 재고 · 금고 · 원고 · 경고 · 최고).
  const CHAIN_RE = /([가-힣](?<!냉장|창|광|보|참|재|금|원|경|최|신|제|출|예|선|피|친|물|연|그리|고)고|고서|고\s나서|한\s뒤|[가-힣]며|면서(까지|도)?|다가|아서|어서|해서|서서|[가-힣](?<!이|오|피|손|항|바|여|년|올|작|내|금|후|십|해|건|방|기|화|멀쩡|괜찮|깨끗|조용|따뜻|시원|비슷|똑같|중요|필요|가능|간단|복잡|편|불편|이상|당연|충분|분명|확실|정확|심각|위험|안전|건강|행복|답답|막막|허탈|당황|든든|뿌듯|무|미안|고마|미묘|애매)해)\s/;
  const PARALLEL_RE = /[가-힣]+도\s[가-힣]+도\s/;
  const PAIR_OBJ_RE = /[가-힣]+[와과]\s[가-힣\s]{1,20}[을를]\s/;
  const INFO_DELIVERY_RE = /(설명|확인|소개|정리|보여\s?주|보여준|전달|알려\s?주|알려준|제시|비교|마무리|실행|수행|강조|안내)[가-힣]*(는|다는|ㄴ다는)\s?(것|사실|점|내용)[.!?…]*$/;
  const TIGHT_LAYOUT_RE = /상반신|얼굴|표정|클로즈|눈동자|입가|가슴\s?위/;
  const ENUM_RE = /^(첫|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\s?번째|^(마지막|다음|끝으로|셋째|넷째|둘째)[은는으]/;
  const ASKED_RE = /\?|까요|나요|[을일ㄹ]까(?![^\s.!?,]*[지고])|까\s?싶|냐고|냐는|는지\b|을지\b|죠\s?\?/;
  const UMBRELLA_RE = /^(집|집\s?안|실내|실외|야외|바깥|현장|사무실|회사|학교|건물|도시|서울|마을|동네|나라|세상|어딘가|공간|매장|매장\s?안|가게|가게\s?안|방\s?안|편의점\s?(매장\s?)?안|[가-힣]+\s?겸\s?[가-힣]+)$/;
  const ELAPSED_RE = /(뒤|후|지나|만에|이튿날|다음\s?날|째)/; const ELAPSED_CUE_RE = /날짜|달력|캘린더|시계|카드|먼지|쌓인|바랜|시든|자란|변한|낡은|줄어든|늘어난|뒤|후/;
  const PERSON_RE = /사람|인물|손님|남자|여자|아이|소년|소녀|남성|여성|주인|점원|딸깍맨|로봇|세종|신하|백성|화자|리더|팀원|직원|얼굴|손이|손을|손과/;
  const ASK_RE = /왜|어떻게|언제|어디|무엇|뭘|뭐|누가|누구|얼마나|어느|어떤/g;
  const CAMERA_RE = /(카메라|렌즈|화면)[^,.·]*?(향해|향한|향하|향함|바라봄|바라보\S*|보며|보고|본다|주시)|정면[을으]?로?\s?(향해|향한|향함|바라봄|바라보\S*|본다)/g;
  const MEASURE_RE = /\d+(\.\d+)?\s?(%|퍼센트|배|명|건|원|분|초|시간|킬로|kg|그램|g|미터|m|도|개|년|배)/;
  const NIGHT_RE = /밤|새벽|저녁|자정|해\s?질/; const NIGHT_CUE_RE = /스탠드|조명|불빛|어두|깜깜|커튼|창밖|시계|달빛|취침|잠들|불을\s?끄|불이\s?꺼|밤|저녁|새벽/;
  const MORNING_RE = /아침|오전|낮|정오|한낮/; const MORNING_CUE_RE = /햇살|햇빛|아침|창으로\s?든|커튼\s?사이|알람|시계|낮|밝은|환한/;
  const EXPLAIN_MODES = ['motion_html', 'data_graph', 'editorial_html', 'object_html', 'character_html'];
  const NO_PERSON_RE = /(인물|사람)\s?(없음|없는|없이|은\s?없|이\s?없)/g;
  const GAZE_RE = /[을를]\s?(향해|향한|향하|보며|보고|바라보|마주|쳐다보|올려다보|내려다보)|바라봄|마주\s?봄|주시/;
  const grams = v => { const c = bare(v); const g = new Set(); for (let i = 0; i < c.length - 1; i++) g.add(c.slice(i, i + 2)); return g; };
  /** Share of the smaller string's character bigrams found in the other — 1 means one contains the other. */
  function overlap(a, b) {
    const A = grams(a), B = grams(b);
    if (!A.size || !B.size) { const x = bare(a), y = bare(b); return x && y && (x.indexOf(y) !== -1 || y.indexOf(x) !== -1) ? 1 : 0; }
    let n = 0;
    A.forEach(x => { if (B.has(x)) n++; });
    return n / Math.min(A.size, B.size);
  }

  function ownerOf(structure, no) {
    return (structure.sequences || []).find(q => Array.isArray(q.scenes) && q.scenes.indexOf(no) !== -1) || null;
  }

  /** Structural findings — [{ level: 'bad' | 'warn', where, what }]. */
  // L07: one definition feeds MCP discovery, runtime validation and the board icons.
  const EYELINE_SCHEMA = {
    type: 'object', additionalProperties: false, required: ['mode'],
    description: 'Screen-relative gaze, separate from body facing. Optional on unrelated cuts; required on gaze cuts in a scene that uses eyeline. Legacy omissions warn.',
    allOf: [
      { if: { properties: { mode: { enum: ['none', 'intentional', 'withhold'] } } }, then: { required: ['reason'] } },
      { if: { properties: { mode: { enum: ['exchange', 'shared', 'look', 'pov', 'reaction', 'intentional', 'withhold'] } } }, then: { required: ['subject', 'target', 'horizontal', 'vertical', 'targetDistance'] } },
      { if: { properties: { mode: { enum: ['exchange', 'shared', 'pov', 'reaction'] } } }, then: { required: ['matchShot'] } },
      { if: { properties: { mode: { const: 'lens' } } }, then: { required: ['subject'] } }
    ],
    properties: {
      mode: { type: 'string', description: 'Gaze relationship: exchange, shared target, look, POV, reaction, lens, withheld answer, intentional break or not applicable', enum: ['exchange', 'shared', 'look', 'pov', 'reaction', 'lens', 'withhold', 'intentional', 'none'] },
      subject: { type: 'string', minLength: 1, description: 'Stable actor identifier; POV owner on a pov cut' },
      target: { type: 'string', minLength: 1, description: 'Stable actor or object identifier being watched' },
      horizontal: { type: 'string', description: 'Eye direction in the camera frame, not body orientation', enum: ['left', 'center', 'right'] },
      vertical: { type: 'string', description: 'Eye direction relative to the target eye height', enum: ['up', 'level', 'down'] },
      targetDistance: { type: 'string', enum: ['near', 'medium', 'far'], description: 'Actor-to-target distance, not camera shot size' },
      matchShot: { type: 'integer', minimum: 1, description: 'Linked playback shot, 1-based, in the same scene; existing references remap on insert/remove' },
      reason: { type: 'string', minLength: 1, description: 'Required for none, intentional and withhold; explain the choice' },
      marker: { type: 'string', minLength: 1, description: 'Filmed cut: concrete target at the absent partner eye height' }
    }
  };
  function validateEyeline(e) {
    const errors = [];
    if (!e || typeof e !== 'object' || Array.isArray(e)) return ['eyeline must be an object'];
    Object.keys(e).forEach(k => {
      const rule = Object.prototype.hasOwnProperty.call(EYELINE_SCHEMA.properties, k) ? EYELINE_SCHEMA.properties[k] : null, v = e[k];
      if (!rule) { errors.push('unknown eyeline field: ' + k); return; }
      if (rule.type === 'string' && (typeof v !== 'string' || !v.trim())) errors.push(k + ' must be nonempty text');
      if (rule.enum && rule.enum.indexOf(v) < 0) errors.push(k + ' is outside the eyeline vocabulary');
      if (rule.type === 'integer' && !posInt(v)) errors.push(k + ' must be a positive integer');
    });
    const required = new Set(EYELINE_SCHEMA.required);
    EYELINE_SCHEMA.allOf.forEach(branch => {
      const condition = branch.if.properties.mode;
      if (condition.enum ? condition.enum.includes(e.mode) : condition.const === e.mode)
        branch.then.required.forEach(k => required.add(k));
    });
    required.forEach(k => {
      if (e[k] === undefined) errors.push(k + ' is required for ' + (e.mode || 'eyeline'));
    });
    if (e.mode === 'none' && Object.keys(e).some(k => !['mode', 'reason'].includes(k))) errors.push('none carries only mode and reason');
    if (e.mode === 'lens' && ((e.horizontal && e.horizontal !== 'center') || (e.target && e.target !== 'camera'))) errors.push('lens looks at camera, horizontally centered');
    return errors;
  }
  const framingOf = card => (typeof module === 'object' && module.exports ? require('./scene-direction.js') : root.SCENE_DIRECTION).framing(card || {});
  function eyelineNeeded(s) {
    const sh = s && s.shot || {};
    return !!(PLACED(s) && !sh.lineNeutral && !(sh.render && ['motion_html', 'data_graph', 'editorial_html', 'object_html'].includes(sh.render.mode)) &&
      (sh.space && text(sh.space.line) || ['pov', 'ots'].includes(framingOf(s).viewpoint) || framingOf(s).cutRole === 'reaction'));
  }
  function checkEyelines(shots, draft) {
    const out = [], add = (i, message, level) => out.push({ level: level || (draft ? 'later' : 'bad'), where: 'shot ' + (i + 1), what: 'shot.eyeline: ' + message });
    shots.forEach((s, i) => {
      if (!s) return;
      const e = s.shot && s.shot.eyeline;
      const enrolled = shots.some(x => x && x.scene === s.scene && x.shot && x.shot.eyeline);
      if (e === undefined) {
        if (eyelineNeeded(s)) add(i, 'record the gaze relation, or none with a reason for a movement-only axis', enrolled ? undefined : 'warn');
        return;
      }
      const errors = validateEyeline(e);
      errors.forEach(msg => add(i, msg, 'bad'));
      if (errors.length || e.mode === 'none') return;
      if (e.matchShot !== undefined) {
        const other = shots[e.matchShot - 1], b = other && other.shot && other.shot.eyeline;
        if (!other || e.matchShot === i + 1 || !s.scene || other.scene !== s.scene || !PLACED(other)) {
          add(i, 'matchShot must name another playback shot in the same scene'); return;
        }
        if (['exchange', 'shared', 'pov', 'reaction'].includes(e.mode) && (!b || b.mode === 'none')) {
          add(i, 'linked shot must declare its eyeline'); return;
        }
        if (!b || validateEyeline(b).length) return;
        if (e.mode === 'exchange') {
          const opposite = { left: 'right', right: 'left' }, vertical = { up: 'down', down: 'up', level: 'level' };
          if (b.mode !== 'exchange' || b.subject !== e.target || b.target !== e.subject) add(i, 'exchange must link reciprocal actors');
          if (b.horizontal !== opposite[e.horizontal] || b.vertical !== vertical[e.vertical]) add(i, 'exchange directions must oppose horizontally and correspond vertically');
          if (b.targetDistance !== e.targetDistance) add(i, 'exchange target distances disagree');
        }
        if (e.mode === 'shared' && (b.mode !== 'shared' || b.target !== e.target || b.horizontal !== e.horizontal)) add(i, 'shared gaze must keep its target and horizontal direction');
        if (e.mode === 'pov' && (!['look', 'exchange', 'shared', 'withhold', 'intentional'].includes(b.mode) || e.matchShot >= i + 1 || b.subject !== e.subject || b.target !== e.target)) add(i, 'POV links an earlier look by the same subject at the same target');
        if (e.mode === 'reaction' && (e.matchShot >= i + 1 || b.mode !== 'pov' || b.subject !== e.subject || b.target !== e.target)) add(i, 'reaction links an earlier POV by the same subject at the same target');
      }
      if (e.mode === 'pov' && !shots.slice(i + 1).some(x => x && x.scene === s.scene && x.shot && x.shot.eyeline && x.shot.eyeline.mode === 'reaction' && x.shot.eyeline.matchShot === i + 1))
        add(i, 'POV has no later reaction; review whether the missing face serves the scene', 'warn');
    });
    return out;
  }
  function eyelineText(e) {
    if (!e || validateEyeline(e).length) return '';
    if (e.mode === 'none') return 'No gaze relation: ' + e.reason;
    if (e.mode === 'lens') return e.subject + ' looks directly into the camera lens';
    const view = e.mode === 'pov' ? 'POV of ' + e.subject + ', looking at ' + e.target : e.subject + ' looks at ' + e.target;
    return view + ', screen-' + e.horizontal + ', ' + e.vertical + ', target distance ' + e.targetDistance;
  }

  // L10: structured framing intent; actual pixels still need visual review.
  const COMPOSITION_SCHEMA = {
    type: 'object', additionalProperties: false, required: ['mode'],
    description: 'L10 composition plan. Related cuts in a scene using this property require a plan; legacy omissions warn. Coordinates are relative to the final frame. Safe zones inherit FORMAT.',
    properties: {
      mode: { type: 'string', enum: ['standard', 'intentional', 'none'], description: 'Conventional framing, deliberate departure, or not applicable' },
      subject: { type: 'string', minLength: 1, description: 'Stable identifier of the principal framed subject; use the eyeline subject when applicable' },
      subjectKind: { type: 'string', enum: ['face', 'body', 'object'], description: 'Visible face, body without a readable face, or oriented object' },
      position: { type: 'string', enum: ['far-left', 'left', 'center', 'right', 'far-right'], description: 'Principal subject position in the final camera frame; far-left and far-right sit beyond the third, near the edge' },
      eyeHeight: { type: 'number', minimum: 0, maximum: 1, description: 'Visible eyes measured from top, normalized 0..1; one third is advice, not a mandatory value' },
      headroom: { type: 'string', enum: ['generous', 'natural', 'tight', 'cropped', 'na'], description: 'Planned space above the crown; cropped is valid for close shots; na for no visible head' },
      lookRoom: { type: 'string', enum: ['left', 'right', 'balanced', 'none'], description: 'Side reserved for gaze; balanced for frontal gaze, none when inapplicable' },
      movement: { type: 'string', enum: ['left', 'right', 'toward', 'away', 'stationary'], description: 'Subject movement on screen, independent of gaze and camera movement' },
      leadRoom: { type: 'string', enum: ['left', 'right', 'balanced', 'none'], description: 'Side reserved for subject travel; none for stationary subjects' },
      reason: { type: 'string', minLength: 1, description: 'Required for intentional departures and not-applicable cuts' }
    },
    allOf: [
      { if: { properties: { mode: { enum: ['standard', 'intentional'] } } }, then: { required: ['subject', 'subjectKind', 'position', 'movement', 'leadRoom'] } },
      { if: { properties: { mode: { enum: ['intentional', 'none'] } } }, then: { required: ['reason'] } },
      { if: { required: ['subjectKind'], properties: { subjectKind: { const: 'face' } } }, then: { required: ['eyeHeight', 'headroom', 'lookRoom'] } }
    ]
  };
  function validateComposition(c) {
    if (!c || typeof c !== 'object' || Array.isArray(c)) return ['composition must be an object'];
    const errors = [], required = new Set(COMPOSITION_SCHEMA.required);
    Object.keys(c).forEach(k => {
      const r = Object.prototype.hasOwnProperty.call(COMPOSITION_SCHEMA.properties, k) && COMPOSITION_SCHEMA.properties[k], v = c[k];
      if (!r) { errors.push('unknown composition field: ' + k); return; }
      if (r.type === 'string' && (typeof v !== 'string' || !v.trim())) errors.push(k + ' must be nonempty text');
      if (r.enum && !r.enum.includes(v)) errors.push(k + ' is outside the composition vocabulary');
      if (r.type === 'number' && (typeof v !== 'number' || !Number.isFinite(v) || v < r.minimum || v > r.maximum)) errors.push(k + ' must be a finite number in 0..1');
    });
    COMPOSITION_SCHEMA.allOf.forEach(b => {
      if (Object.entries(b.if.properties).every(([k, r]) => r.enum ? r.enum.includes(c[k]) : c[k] === r.const)) b.then.required.forEach(k => required.add(k));
    });
    required.forEach(k => { if (c[k] === undefined) errors.push(k + ' is required'); });
    if (c.mode === 'none' && Object.keys(c).some(k => !['mode', 'reason'].includes(k))) errors.push('none carries only mode and reason');
    if (c.subjectKind === 'face' && c.headroom === 'na') errors.push('visible face requires a headroom plan');
    return errors;
  }
  function compositionNeeded(s) {
    const sh = s && s.shot || {}, e = sh.eyeline;
    if (!s || ['motion_html', 'data_graph', 'editorial_html'].includes(sh.render && sh.render.mode)) return false;
    // A structured opening view (shot-view.md) records the subject, crop and viewpoint: the framing intent is written.
    if (s.visual && s.visual.camera && s.visual.camera.view) return false;
    const frame = framingOf(s);
    return !!(e && !['none', 'pov'].includes(e.mode) || sh.space && text(sh.space.facing) ||
      ['mcu','cu','choker'].includes(frame.size) || frame.viewpoint === 'ots' || frame.cutRole === 'reaction' || ['two','three','group'].includes(frame.arrangement));
  }
  const compositionSide = position => String(position || '').replace(/^far-/, '');
  // An opening that declares its own headroom or off-third eye line replaces the size catalogue's default eye line.
  function ownsEyeLine(c) {
    return !!c && !validateComposition(c).length && c.mode !== 'none' && (['generous', 'tight', 'cropped'].includes(c.headroom) ||
      c.eyeHeight !== undefined && Math.abs(c.eyeHeight - 1 / 3) > 0.1);
  }
  function checkCompositions(shots, draft) {
    const out = [];
    shots.forEach((s, i) => {
      if (!s) return;
      const sh = s.shot || {}, c = sh.composition, e = sh.eyeline;
      const add = (msg, level) => out.push({ level: level || (draft ? 'later' : 'bad'), where: 'shot ' + (i + 1), what: 'shot.composition: ' + msg });
      if (c === undefined) {
        if (sh.framing !== undefined) {
          validateFraming(sh.framing).forEach(msg => out.push({ level: 'bad', where: 'shot ' + (i + 1), what: 'shot.framing: ' + msg }));
          return;
        }
        if (compositionNeeded(s)) add('record framing intent or none with a reason', s.scene && shots.some(x => x && x.scene === s.scene && x.shot && x.shot.composition) ? undefined : 'warn');
        return;
      }
      if (sh.framing !== undefined) validateFraming(sh.framing).forEach(msg => out.push({ level: 'bad', where: 'shot ' + (i + 1), what: 'shot.framing: ' + msg }));
      const errors = validateComposition(c);
      errors.forEach(msg => add(msg, 'bad'));
      if (errors.length || c.mode === 'none') return;
      if (e && !['none', 'pov'].includes(e.mode) && e.subject && c.subject !== e.subject) add('principal subject differs from eyeline subject; align the identifiers');
      if (c.mode === 'intentional') {
        const side = compositionSide(c.position);
        if (side !== 'center' && c.lookRoom === side) add('the subject already fills the side named in lookRoom; a short-sided frame sets lookRoom none', 'warn');
        return;
      }
      if (e && !['none', 'pov'].includes(e.mode) && ['left', 'right'].includes(e.horizontal)) {
        if (c.lookRoom !== e.horizontal) add('reserve lookRoom on the gaze side, or declare intentional with a reason');
        if (compositionSide(c.position) === e.horizontal) add('subject occupies the gaze-side edge; review actual look room', 'warn');
      }
      if (['left', 'right'].includes(c.movement) && c.leadRoom !== c.movement) add('reserve leadRoom in the travel direction, or declare intentional with a reason');
      if (c.movement === 'stationary' && c.leadRoom !== 'none') add('stationary subject has leadRoom; review travel intent', 'warn');
      if (c.eyeHeight !== undefined && Math.abs(c.eyeHeight - 1 / 3) > 0.15) add('eye height departs from the upper-third convention; review the image', 'warn');
      // layout is prose: only explicit principal-subject phrases can be compared reliably.
      const layout = sh.space && sh.space.layout;
      if (typeof layout === 'string') {
        const escaped = c.subject.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const match = layout.match(new RegExp('(?:^|[,;]\\s*)' + escaped + '\\s+(?:is\\s+)?on the (left|right)(?: third| side)?', 'i'));
        if (match && match[1].toLowerCase() !== compositionSide(c.position)) add('space.layout and composition.position disagree', 'warn');
      }
    });
    return out;
  }
  function compositionText(c) {
    if (!c || validateComposition(c).length || c.mode === 'none') return '';
    return 'Frame ' + c.subject + ' at ' + (/^far-/.test(c.position) ? 'the far ' + compositionSide(c.position) + ' edge of the frame' : 'screen-' + c.position) +
      (c.eyeHeight !== undefined ? ', eyes ' + Math.round(c.eyeHeight * 100) + '% from top' : '') +
      (c.headroom ? ', headroom ' + c.headroom : '') + (c.lookRoom ? ', look room ' + c.lookRoom : '') +
      ', subject travel ' + c.movement + ', lead room ' + c.leadRoom +
      (c.reason ? '; framing intent: ' + c.reason.replace(/[.\s]+$/, '') : '') + '. Keep key facial features clear of the format subtitle and platform UI safe zones';
  }

  // First-class emotional space & framing contract (coexists orthogonally with visual.camera.view).
  const FRAMING_BALANCES = ['centered_formal', 'rule_of_thirds', 'short_sided', 'edge_isolated', 'prop_counterweight', 'filled_eliminate'];
  const FRAMING_HORIZONTALS = ['far-left', 'left-third', 'center', 'right-third', 'far-right'];
  const FRAMING_VERTICALS = ['upper', 'mid', 'lower'];
  const FRAMING_LEAD_STATES = ['open', 'balanced', 'short-sided', 'choked', 'na'];
  const FRAMING_HEADROOMS = ['vast', 'generous', 'natural', 'tight', 'oppressive', 'cropped', 'na'];
  const FRAMING_SPACE_SIDES = ['left', 'right', 'top', 'bottom', 'surround', 'none'];
  const FRAMING_SPACE_WEIGHTS = ['none', 'minimal', 'moderate', 'dominant'];
  const FRAMING_SPACE_ROLES = ['loneliness', 'overwhelm', 'trapped_void', 'prop_clue', 'threat_watch', 'breathing', 'none'];
  const FRAMING_FG_KINDS = ['none', 'frame-in-frame', 'partial-edge', 'prop-foreground', 'ots-shoulder'];
  const FRAMING_BG_TREATMENTS = ['deep-context', 'natural', 'soft-recede', 'dark-kill', 'eliminated'];
  const FRAMING_SCHEMA = {
    type: 'object', additionalProperties: false,
    description: 'Emotional space and framing plan (asymmetric placement, lead room, headroom, negative space, foreground framing, background separation). Coexists with visual.camera.view.',
    properties: {
      balance: { type: 'string', enum: FRAMING_BALANCES },
      subjectPlacement: {
        type: 'object', additionalProperties: false, required: ['horizontal'],
        properties: {
          subjectId: { type: 'string', minLength: 1 },
          horizontal: { type: 'string', enum: FRAMING_HORIZONTALS },
          vertical: { type: 'string', enum: FRAMING_VERTICALS },
          anchorX: { type: 'number', minimum: 0.05, maximum: 0.95 },
          anchorY: { type: 'number', minimum: 0.05, maximum: 0.95 },
        },
      },
      leadRoom: {
        type: 'object', additionalProperties: false, required: ['state'],
        properties: {
          state: { type: 'string', enum: FRAMING_LEAD_STATES },
          frontSpacePct: { type: 'number', minimum: 0, maximum: 95 },
          backSpacePct: { type: 'number', minimum: 0, maximum: 95 },
        },
      },
      headroom: { type: 'string', enum: FRAMING_HEADROOMS },
      negativeSpace: {
        type: 'object', additionalProperties: false, required: ['side', 'weight', 'role'],
        properties: {
          side: { type: 'string', enum: FRAMING_SPACE_SIDES },
          weight: { type: 'string', enum: FRAMING_SPACE_WEIGHTS },
          filledWith: { type: 'string', minLength: 1 },
          role: { type: 'string', enum: FRAMING_SPACE_ROLES },
        },
      },
      foreground: {
        type: 'object', additionalProperties: false, required: ['kind'],
        properties: {
          kind: { type: 'string', enum: FRAMING_FG_KINDS },
          element: { type: 'string', minLength: 1 },
          edges: { type: 'array', items: { type: 'string', enum: ['left', 'right', 'top', 'bottom'] } },
          blur: { type: 'string', enum: ['soft', 'sharp'] },
          transparent: { type: 'boolean' },
          gazeProp: { type: 'string', minLength: 1 },
        },
      },
      backgroundSeparation: {
        type: 'object', additionalProperties: false, required: ['treatment'],
        properties: {
          treatment: { type: 'string', enum: FRAMING_BG_TREATMENTS },
          note: { type: 'string', minLength: 1 },
        },
      },
      reason: { type: 'string', minLength: 1 },
    },
  };
  function validateFraming(f) {
    if (!f || typeof f !== 'object' || Array.isArray(f)) return ['framing must be an object'];
    const errors = [];
    for (const k of Object.keys(f)) if (!Object.hasOwn(FRAMING_SCHEMA.properties, k)) errors.push('unknown framing field: ' + k);
    if (f.balance !== undefined && !FRAMING_BALANCES.includes(f.balance)) errors.push('invalid framing.balance');
    if (f.headroom !== undefined && !FRAMING_HEADROOMS.includes(f.headroom)) errors.push('invalid framing.headroom');
    if (f.subjectPlacement !== undefined) {
      const p = f.subjectPlacement;
      if (!p || typeof p !== 'object' || Array.isArray(p) || !FRAMING_HORIZONTALS.includes(p.horizontal)) errors.push('framing.subjectPlacement.horizontal is required');
      else {
        if (p.vertical !== undefined && !FRAMING_VERTICALS.includes(p.vertical)) errors.push('invalid framing.subjectPlacement.vertical');
        if (p.anchorX !== undefined && (typeof p.anchorX !== 'number' || !Number.isFinite(p.anchorX) || p.anchorX < 0.05 || p.anchorX > 0.95)) errors.push('invalid framing.subjectPlacement.anchorX');
        if (p.anchorY !== undefined && (typeof p.anchorY !== 'number' || !Number.isFinite(p.anchorY) || p.anchorY < 0.05 || p.anchorY > 0.95)) errors.push('invalid framing.subjectPlacement.anchorY');
      }
    }
    if (f.leadRoom !== undefined) {
      const lr = f.leadRoom;
      if (!lr || typeof lr !== 'object' || Array.isArray(lr) || !FRAMING_LEAD_STATES.includes(lr.state)) errors.push('invalid framing.leadRoom.state');
    }
    if (f.negativeSpace !== undefined) {
      const ns = f.negativeSpace;
      if (!ns || typeof ns !== 'object' || Array.isArray(ns) || !FRAMING_SPACE_SIDES.includes(ns.side) || !FRAMING_SPACE_WEIGHTS.includes(ns.weight) || !FRAMING_SPACE_ROLES.includes(ns.role))
        errors.push('framing.negativeSpace requires valid side, weight and role');
    }
    if (f.foreground !== undefined) {
      const fg = f.foreground;
      if (!fg || typeof fg !== 'object' || Array.isArray(fg) || !FRAMING_FG_KINDS.includes(fg.kind)) errors.push('invalid framing.foreground.kind');
      else if (fg.kind !== 'none' && (!fg.element || typeof fg.element !== 'string' || !fg.element.trim())) errors.push('framing.foreground.element is required when kind is not none');
    }
    if (f.backgroundSeparation !== undefined) {
      const bg = f.backgroundSeparation;
      if (!bg || typeof bg !== 'object' || Array.isArray(bg) || !FRAMING_BG_TREATMENTS.includes(bg.treatment)) errors.push('invalid framing.backgroundSeparation.treatment');
    }
    if (f.reason !== undefined && (typeof f.reason !== 'string' || !f.reason.trim())) errors.push('framing.reason must be nonempty text');
    return errors;
  }
  function normalizeFraming(shot) {
    const sh = shot && shot.shot ? shot.shot : shot;
    if (!sh || typeof sh !== 'object') return undefined;
    if (sh.framing && typeof sh.framing === 'object') return sh.framing;
    const c = sh.composition;
    if (!c || typeof c !== 'object' || c.mode === 'none') return undefined;
    const horizontal = c.position === 'left' ? 'left-third' : c.position === 'right' ? 'right-third' : 'center';
    const gaze = sh.eyeline && ['left', 'right'].includes(sh.eyeline.horizontal) ? sh.eyeline.horizontal : undefined;
    const shortSided = c.mode === 'intentional' && (c.lookRoom === 'none' || (gaze && c.position === gaze));
    return {
      balance: shortSided ? 'short_sided' : c.position === 'center' ? 'centered_formal' : 'rule_of_thirds',
      subjectPlacement: { ...(c.subject ? { subjectId: c.subject } : {}), horizontal },
      leadRoom: { state: shortSided ? 'short-sided' : c.lookRoom === 'balanced' ? 'balanced' : c.lookRoom === 'none' ? 'na' : 'open' },
      headroom: c.headroom || 'natural',
      ...(c.reason ? { reason: c.reason } : {}),
    };
  }
  function framingText(f, opts = {}) {
    if (!f || validateFraming(f).length) return '';
    const bits = [];
    const who = f.subjectPlacement?.subjectId || opts.subject || 'the principal subject';
    const h = f.subjectPlacement?.horizontal;
    const v = f.subjectPlacement?.vertical;
    const defaultPct = { 'far-left': 20, 'left-third': 33, center: 50, 'right-third': 67, 'far-right': 80 };
    const pct = f.subjectPlacement?.anchorX !== undefined ? Math.round(f.subjectPlacement.anchorX * 100) : (h ? defaultPct[h] : undefined);
    const edgeSide = h === 'far-left' || h === 'left-third' ? 'left' : h === 'far-right' || h === 'right-third' ? 'right' : null;
    const oppSide = edgeSide === 'left' ? 'right' : edgeSide === 'right' ? 'left' : null;
    const vertNote = v === 'upper' ? ' in the upper band' : v === 'lower' ? ' in the lower band' : '';
    if (f.balance === 'short_sided' && edgeSide) {
      const frontPct = f.leadRoom?.frontSpacePct !== undefined ? Math.round(f.leadRoom.frontSpacePct) : 12;
      const backPct = f.leadRoom?.backSpacePct !== undefined ? Math.round(f.leadRoom.backSpacePct) : 58;
      bits.push(`Asymmetric short-sided framing: pin ${who} close to the ${edgeSide} frame edge (around ${pct}% from left${vertNote}) so the gaze presses against the near ${edgeSide} border with under ${frontPct}% space ahead, leaving roughly ${backPct}% open space behind on the ${oppSide}`);
    } else if (f.balance === 'edge_isolated' && edgeSide) {
      bits.push(`Asymmetric edge-isolated framing: place ${who} small near the ${h.replace('-', ' ')} edge (around ${pct}% from left${vertNote}), dwarfed by the surrounding space on the ${oppSide}`);
    } else if (f.balance === 'prop_counterweight' && edgeSide) {
      const prop = f.foreground?.gazeProp ? ` toward ${f.foreground.gazeProp} on the ${oppSide}` : ` balancing the story prop on the ${oppSide}`;
      bits.push(`Asymmetric prop-counterweight framing: place ${who} on the ${h.replace('-', ' ')} (around ${pct}% from left${vertNote}), angling attention${prop}`);
    } else if (f.balance === 'filled_eliminate') {
      bits.push(`Tight filled framing: let ${who} dominate the frame with surrounding space stripped away`);
    } else if (h) {
      bits.push(`Place ${who} at ${h.replace('-', ' ')} (around ${pct}% from left${vertNote})`);
    }
    if (f.leadRoom?.state === 'open' && edgeSide && f.balance !== 'short_sided') {
      const frontPct = f.leadRoom.frontSpacePct !== undefined ? ` (around ${Math.round(f.leadRoom.frontSpacePct)}% open space)` : '';
      bits.push(`Reserve open look room ahead of the gaze toward the ${oppSide} side${frontPct}`);
    } else if ((f.leadRoom?.state === 'short-sided' || f.leadRoom?.state === 'choked') && f.balance !== 'short_sided') {
      bits.push('Compress look room tightly against the near frame border on the gaze side so the edge presses back');
    }
    const headroomMap = {
      vast: 'Expansive vertical headroom above the figure so the environment dominates the upper frame',
      generous: 'Generous headroom above the crown',
      natural: 'Natural headroom above the crown',
      tight: 'Tight headroom with minimal margin above the hair crown',
      oppressive: 'Oppressive compressed headroom with the top of the head pressing close to the upper frame edge',
      cropped: 'Top of the hair crown lightly cropped by the upper frame edge',
    };
    if (f.headroom && headroomMap[f.headroom]) bits.push(headroomMap[f.headroom]);
    if (f.negativeSpace && f.negativeSpace.weight !== 'none' && f.negativeSpace.side !== 'none') {
      const sideWords = f.negativeSpace.side === 'surround' ? 'surrounding' : `${f.negativeSpace.side}-side`;
      const fill = f.negativeSpace.filledWith ? ` filled with ${String(f.negativeSpace.filledWith).trim().replace(/[.\s]+$/, '')}` : '';
      bits.push(`${f.negativeSpace.weight === 'dominant' ? 'Dominant' : 'Deliberate'} ${sideWords} negative space${fill}`);
    }
    if (f.foreground && f.foreground.kind !== 'none' && f.foreground.element) {
      const edges = Array.isArray(f.foreground.edges) && f.foreground.edges.length ? ` along the ${f.foreground.edges.join(' and ')} edge${f.foreground.edges.length > 1 ? 's' : ''}` : '';
      const blur = f.foreground.blur === 'sharp' ? 'sharp' : 'soft out-of-focus';
      const el = String(f.foreground.element).trim().replace(/[.\s]+$/, '');
      if (f.foreground.kind === 'frame-in-frame') bits.push(`Foreground frame-in-frame: ${blur} ${el}${edges} partially enclosing the view`);
      else if (f.foreground.kind === 'prop-foreground') bits.push(`Foreground prop layer: ${blur} ${el}${edges}`);
      else if (f.foreground.kind === 'partial-edge') bits.push(`Foreground edge layer: ${blur} ${el}${edges}`);
      else if (f.foreground.kind === 'ots-shoulder') bits.push(`Foreground shoulder layer: ${blur} ${el}${edges}`);
    }
    if (f.backgroundSeparation) {
      const note = f.backgroundSeparation.note ? `: ${String(f.backgroundSeparation.note).trim().replace(/[.\s]+$/, '')}` : '';
      const bgMap = {
        'deep-context': `Background kept legible in deep context${note}`,
        'soft-recede': `Background softly recessed in gentle blur so the subject and cue stand out${note}`,
        'dark-kill': `Background suppressed into dark out-of-focus shadow so attention stays locked on the subject${note}`,
        eliminated: `Background eliminated around the single detail${note}`,
      };
      if (bgMap[f.backgroundSeparation.treatment]) bits.push(bgMap[f.backgroundSeparation.treatment]);
    }
    return bits.join('. ');
  }
  function antiRecenteringLock(f) {
    if (!f || typeof f !== 'object') return '';
    if (['short_sided', 'edge_isolated', 'prop_counterweight'].includes(f.balance)) {
      return 'Maintain the asymmetric off-center framing and edge margin from the opening frame throughout the take, keeping the subject pinned in its authored screen zone.';
    }
    if (f.headroom === 'oppressive' || f.headroom === 'tight') {
      return 'Keep the tight upper headroom and compressed framing from the opening frame throughout the take.';
    }
    return '';
  }

  // First-class directional lighting sculpture contract (coexists with legacy shot.light string).
  const LIGHTING_MODES = ['inherit_scene', 'angle_and_exposure', 'motivated_change'];
  const LIGHTING_KEYS = ['camera-left', 'camera-right', 'top-practical', 'rear-left-rim', 'rear-right-rim', 'rear-backlight', 'under-screen', 'window-side', 'ambient-diffused'];
  const LIGHTING_CONTRASTS = ['flat_neutral', 'natural_soft', 'sculpted_3to1', 'high_contrast_low_key', 'silhouette_rim'];
  const LIGHTING_FACE_EXPOSURES = ['even', 'side_shadow_half', 'front_in_shadow_rim_only', 'motivated_underlit', 'not_applicable'];
  const LIGHTING_EYELIGHTS = ['natural', 'pinpoint_catchlight', 'screen_reflection', 'window_reflection', 'suppressed_threat', 'not_applicable'];
  const LIGHTING_BG_FALLOFFS = ['match_subject', 'soft_dim', 'dark_suppressed', 'void_isolation'];
  const LIGHTING_DARKNESS = ['none', 'look_direction', 'behind_subject', 'enclosing_edges'];
  const LIGHTING_SCHEMA = {
    type: 'object', additionalProperties: false, required: ['mode', 'keyDirection', 'contrastLevel', 'faceExposure', 'backgroundFalloff'],
    properties: {
      mode: { type: 'string', enum: LIGHTING_MODES },
      keyDirection: { type: 'string', enum: LIGHTING_KEYS },
      contrastLevel: { type: 'string', enum: LIGHTING_CONTRASTS },
      faceExposure: { type: 'string', enum: LIGHTING_FACE_EXPOSURES },
      backlight: {
        type: 'object', additionalProperties: false, required: ['sourceId', 'target'],
        properties: {
          sourceId: { type: 'string', minLength: 1 },
          target: { type: 'string', enum: ['hair_and_shoulders', 'silhouette_edge', 'rain_and_mist'] },
          colorTint: { type: 'string', minLength: 1 },
        },
      },
      eyeLight: {
        type: 'object', additionalProperties: false, required: ['mode'],
        properties: {
          mode: { type: 'string', enum: LIGHTING_EYELIGHTS },
          detail: { type: 'string', minLength: 1 },
        },
      },
      backgroundFalloff: { type: 'string', enum: LIGHTING_BG_FALLOFFS },
      motivatedLightProp: {
        type: 'object', additionalProperties: false, required: ['propId', 'castOn', 'glow'],
        properties: {
          propId: { type: 'string', minLength: 1 },
          castOn: { type: 'array', minItems: 1, items: { type: 'string', enum: ['eyes', 'face', 'hands', 'table'] } },
          glow: { type: 'string', minLength: 1 },
        },
      },
      negativeSpaceDarkness: { type: 'string', enum: LIGHTING_DARKNESS },
      inShotChange: {
        type: 'object', additionalProperties: false, required: ['before', 'cue', 'after'],
        properties: {
          before: { type: 'string', minLength: 1 },
          cue: { type: 'string', minLength: 1 },
          after: { type: 'string', minLength: 1 },
        },
      },
      carryToNext: { type: 'boolean' },
      reason: { type: 'string', minLength: 1 },
    },
  };
  function validateLighting(l) {
    if (!l || typeof l !== 'object' || Array.isArray(l)) return ['lighting must be an object'];
    const errors = [];
    for (const k of Object.keys(l)) if (!Object.hasOwn(LIGHTING_SCHEMA.properties, k)) errors.push('unknown lighting field: ' + k);
    if (!LIGHTING_MODES.includes(l.mode)) errors.push('lighting.mode is required');
    if (!LIGHTING_KEYS.includes(l.keyDirection)) errors.push('lighting.keyDirection is required');
    if (!LIGHTING_CONTRASTS.includes(l.contrastLevel)) errors.push('lighting.contrastLevel is required');
    if (!LIGHTING_FACE_EXPOSURES.includes(l.faceExposure)) errors.push('lighting.faceExposure is required');
    if (!LIGHTING_BG_FALLOFFS.includes(l.backgroundFalloff)) errors.push('lighting.backgroundFalloff is required');
    if (l.negativeSpaceDarkness !== undefined && !LIGHTING_DARKNESS.includes(l.negativeSpaceDarkness)) errors.push('invalid lighting.negativeSpaceDarkness');
    if (l.eyeLight !== undefined && (!l.eyeLight || !LIGHTING_EYELIGHTS.includes(l.eyeLight.mode))) errors.push('invalid lighting.eyeLight.mode');
    return errors;
  }
  function lightingText(l, opts = {}) {
    if (!l || validateLighting(l).length) return '';
    if (opts.phase === 'after' && l.inShotChange?.after) {
      return String(l.inShotChange.after).trim().replace(/[.\s]+$/, '');
    }
    const cleanStr = s => String(s ?? '').trim().replace(/[.\s]+$/, '');
    const parts = [];
    const keyMap = {
      'camera-left': 'directional key light from camera-left',
      'camera-right': 'directional key light from camera-right',
      'top-practical': 'overhead practical key light',
      'rear-left-rim': 'motivated backlight from rear camera-left',
      'rear-right-rim': 'motivated backlight from rear camera-right',
      'rear-backlight': 'motivated rear backlight behind the subject',
      'under-screen': 'motivated under-lighting from a glowing screen below',
      'window-side': 'directional window side light',
      'ambient-diffused': 'soft diffused ambient light',
    };
    const contrastMap = {
      flat_neutral: 'even low-contrast illumination',
      natural_soft: 'natural gentle tonal modeling',
      sculpted_3to1: 'sculpted directional key-to-shadow modeling',
      high_contrast_low_key: 'high-contrast low-key light and deep shadow sculpture',
      silhouette_rim: 'dramatic rim-lit silhouette contrast',
    };
    parts.push(`${keyMap[l.keyDirection] || l.keyDirection} with ${contrastMap[l.contrastLevel] || l.contrastLevel}`);
    if (l.backlight) {
      const tint = l.backlight.colorTint ? `${cleanStr(l.backlight.colorTint)} ` : '';
      const targetMap = {
        hair_and_shoulders: 'along the hair edges and shoulders',
        silhouette_edge: 'tracing the outer silhouette edge',
        rain_and_mist: 'catching rain streaks and mist behind the subject',
      };
      parts.push(`${tint}rim backlight spills ${targetMap[l.backlight.target] || 'along the contour'}`);
    }
    const faceMap = {
      even: 'face evenly illuminated',
      side_shadow_half: 'one side of the face sculpted in directional light while the far cheek falls into deep shadow',
      front_in_shadow_rim_only: 'front of the face falls into deep shadow, separated by glowing edge rim light',
      motivated_underlit: 'lower face and eyes lifted by pale upward practical glow against surrounding shadow',
    };
    if (faceMap[l.faceExposure]) parts.push(faceMap[l.faceExposure]);
    if (l.eyeLight && l.eyeLight.mode !== 'not_applicable') {
      const detail = l.eyeLight.detail ? cleanStr(l.eyeLight.detail) : '';
      const eyeMap = {
        natural: detail || '',
        pinpoint_catchlight: detail || 'one tiny pinpoint catchlight glinting inside the shadowed eyes',
        screen_reflection: detail || 'a crisp luminous screen reflection visible inside the pupils',
        window_reflection: detail || 'tiny exterior light reflected inside the wet eyes',
        suppressed_threat: detail || 'eyes kept deep in brow shadow with minimal specular reflection',
      };
      if (eyeMap[l.eyeLight.mode]) parts.push(eyeMap[l.eyeLight.mode]);
    }
    if (l.motivatedLightProp) {
      parts.push(`${cleanStr(l.motivatedLightProp.glow)} cast onto the ${l.motivatedLightProp.castOn.join(' and ')}`);
    }
    const darkMap = {
      look_direction: 'shadow and darkness massed toward the subject’s gaze direction',
      behind_subject: 'deep shadow stretching behind the subject',
      enclosing_edges: 'deep shadow enclosing the frame edges around the lit area',
    };
    if (l.negativeSpaceDarkness && darkMap[l.negativeSpaceDarkness]) parts.push(darkMap[l.negativeSpaceDarkness]);
    const bgMap = {
      soft_dim: 'background gently dimmed below the subject',
      dark_suppressed: 'background falling off into dark out-of-focus shadow',
      void_isolation: 'surrounding frame edges dropping into near-black shadow',
    };
    if (bgMap[l.backgroundFalloff]) parts.push(bgMap[l.backgroundFalloff]);
    if (l.inShotChange?.before && opts.phase !== 'after') {
      parts.push(`opening light: ${cleanStr(l.inShotChange.before)}`);
    }
    return parts.filter(Boolean).join('; ');
  }
  function lightingLockText(l) {
    if (!l || typeof l !== 'object') return '';
    const sculpted = ['high_contrast_low_key', 'silhouette_rim', 'sculpted_3to1'].includes(l.contrastLevel) ||
      ['front_in_shadow_rim_only', 'side_shadow_half', 'motivated_underlit'].includes(l.faceExposure) ||
      ['dark_suppressed', 'void_isolation'].includes(l.backgroundFalloff);
    const bits = [];
    if (sculpted) {
      const faceKeep = l.faceExposure === 'front_in_shadow_rim_only' ? 'deep front-face shadow and rear rim light'
        : l.faceExposure === 'side_shadow_half' ? 'directional half-shadow across the face'
        : l.faceExposure === 'motivated_underlit' ? 'motivated upward screen glow against surrounding shadow'
        : 'directional light and shadow ratios';
      const eyeKeep = l.eyeLight?.mode === 'pinpoint_catchlight' ? ', tiny eye catchlight'
        : l.eyeLight?.mode === 'screen_reflection' ? ', luminous screen reflection in the pupils'
        : l.eyeLight?.mode === 'window_reflection' ? ', subtle exterior reflection in the eyes' : '';
      const bgKeep = ['dark_suppressed', 'void_isolation'].includes(l.backgroundFalloff) ? ', and dark background falloff' : '';
      bits.push(`Lighting continuity: preserve the opening's ${faceKeep}${eyeKeep}${bgKeep} throughout the take.`);
    }
    if (l.inShotChange?.cue && l.inShotChange?.after) {
      bits.push(`On ${String(l.inShotChange.cue).trim().replace(/[.\s]+$/, '')}, light shifts to ${String(l.inShotChange.after).trim().replace(/[.\s]+$/, '')}.`);
    }
    return bits.join(' ');
  }

  // Focus describes distances. Several readable subjects can occupy the same focal plane.
  const DEPTH_SCHEMA = {
    type: 'object', additionalProperties: false, required: ['mode'],
    description: 'Optional optical depth. Omit unless the shot depends on focus. Name the sharp plane or the subjects that remain clear across distances. Several people can share a plane.',
    properties: {
      mode: { type: 'string', enum: ['shallow', 'moderate', 'deep', 'none'], description: 'shallow isolates a plane, moderate keeps the action clear, deep connects near and far planes, none skips optical depth' },
      reads: { type: 'integer', minimum: 1, description: 'How many separate things the viewer must read in this frame at the same time (a face, a document, a person in the doorway)' },
      focus: { type: 'string', minLength: 1, description: 'Visible detail on one plane for shallow focus or within the action for moderate focus. Do not use a framing label' },
      focusId: { type: 'string', minLength: 1, description: 'Measured focus subject ID in the shared set. Use focus for the photographic intent.' },
      planes: { type: 'array', minItems: 2, maxItems: 3, items: { type: 'string', minLength: 1 }, description: 'deep or moderate: what reads on each plane, listed front to back' },
      planeIds: { type: 'array', minItems: 2, maxItems: 3, items: { type: 'string', minLength: 1 }, description: 'Optional spatial IDs in the same order as planes' },
      sound: { type: 'string', enum: ['near', 'full'], description: 'Historical input. Record new listening choices in sound.perspective independently of optical depth' },
      reason: { type: 'string', minLength: 1, description: 'Optional visual intent. Required for none to explain why optical depth does not apply' }
    },
    allOf: [
      { if: { properties: { mode: { const: 'shallow' } } }, then: { required: ['focus'] } },
      { if: { properties: { mode: { const: 'moderate' } } }, then: { oneOf: [{required:['focus']}, {required:['planes']}] } },
      { if: { properties: { mode: { const: 'deep' } } }, then: { required: ['planes'] } },
      { if: { properties: { mode: { const: 'none' } } }, then: { required: ['reason'] } }
    ]
  };
  const PHOTO_MODES = ['still_camera', 'generated_video', 'stock_video'];
  const FOCUS_EFFECTS = ['focus-in', 'rack-focus'];
  const photoRoute = mode => !mode || PHOTO_MODES.includes(mode);
  // Match a framing label at the end, including a subject followed by its shot size.
  // Distance phrases like "the hand at medium distance" name an actual target.
  const FRAME_CODE = /(?:^|[\s:·,(/-])(?:e?cu|mcu|m?fs|els|ls|ws|ms|ots|pov)$/i;
  const FRAME_EN = /(?:^|[\s:·,(/-])(?:(?:extreme[ -]?)?(?:medium[ -]?)?close[ -]?up(?:[ -]?shot)?|(?:extreme[ -]?)?(?:wide|long|medium|full|two|three|group|bust|establishing|over[ -]the[ -]shoulder)[ -]?shot|(?:low|high|eye[ -]?level)[ -]?angle)$|^(?:medium|wide|full|long)$/i;
  const FRAME_KO = /(?:^|[\s:·,(/-])(?:(?:익스트림\s*)?(?:미디[엄움]\s*)?(?:클로즈[ -]?업|클로즈|미디[엄움]|와이드|웨이스트|오버\s*숄더)(?:\s*[숏샷])?|(?:바스트|풀|롱|투|쓰리|그룹)\s*[숏샷]|(?:낮은|높은|고정|로우|하이|눈높이)\s*(?:시점|구도|앵글)|시점|구도)$|^바스트$/;
  function depthTargetErrors(d) {
    const errors = [];
    for (const raw of [d?.focus, ...(Array.isArray(d?.planes) ? d.planes : [])]) {
      const label = typeof raw==='string' && raw.trim().replace(/[).!。]+$/, '');
      if (label && (FRAME_CODE.test(label) || FRAME_EN.test(label) || FRAME_KO.test(label)))
        errors.push('"' + raw.trim() + '" describes framing. Name the visible detail to keep sharp.');
    }
    for (const key of ['planes','planeIds']) {
      const values = d?.[key];
      if (Array.isArray(values) && new Set(values.map(v=>String(v).trim().toLowerCase())).size !== values.length)
        errors.push(key + ' must name distinct targets in near-to-far order');
    }
    return errors;
  }
  function validateDepth(d, historical = false) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return ['depth must be an object'];
    const errors = [], required = new Set(DEPTH_SCHEMA.required);
    Object.keys(d).forEach(k => {
      const r = Object.prototype.hasOwnProperty.call(DEPTH_SCHEMA.properties, k) && DEPTH_SCHEMA.properties[k], v = d[k];
      if (!r) { errors.push('unknown depth field: ' + k); return; }
      if (r.type === 'string' && (typeof v !== 'string' || !v.trim())) errors.push(k + ' must be nonempty text');
      if (r.enum && !r.enum.includes(v)) errors.push(k + ' is outside the depth vocabulary');
      if (r.type === 'integer' && !posInt(v)) errors.push(k + ' must be a positive integer');
      if (r.type === 'array' && (!Array.isArray(v) || v.length < r.minItems || v.length > r.maxItems || v.some(x => !text(x)))) errors.push(k + ' lists two or three planes, front to back, each nonempty text');
    });
    DEPTH_SCHEMA.allOf.forEach(b => { if (b.if.properties.mode.const === d.mode) b.then.required?.forEach(k => required.add(k)); });
    required.forEach(k => { if (d[k] === undefined) errors.push(k + ' is required for ' + (d.mode || 'depth')); });
    if (d.mode === 'none' && Object.keys(d).some(k => !['mode', 'reason'].includes(k))) errors.push('none carries only mode and reason');
    if (d.mode === 'shallow' && d.planes !== undefined) errors.push('shallow names one focus, not planes');
    if (d.mode === 'deep' && d.focus !== undefined) errors.push('deep names planes, not one focus');
    if (d.mode === 'moderate' && (d.focus === undefined) === (d.planes === undefined))
      errors.push('moderate requires either focus or planes');
    if (d.planeIds !== undefined && (!Array.isArray(d.planes) || d.planes.length !== d.planeIds?.length || d.focusId !== undefined))
      errors.push('planeIds must match planes one-to-one and replace focusId');
    if (historical && (d.mode === 'moderate' || d.planeIds !== undefined)) errors.push('unknown historical depth');
    return historical ? errors : errors.concat(depthTargetErrors(d));
  }
  function guideDepth(mode, focus, rack = false) {
    const planes = Array.isArray(focus);
    return {mode:!rack && mode === 'moderate' ? mode : planes ? 'deep' : 'shallow', ...(planes ? {planes:focus} : {focus})};
  }
  function shotDepthErrors(card) {
    const depth = card.shot?.depth;
    const errors = depth ? validateDepth(depth) : [];
    for (const guide of card.visual?.guideFrames || []) {
      const focus = guide.imageDirection?.focus;
      if (focus !== undefined) errors.push(...validateDepth(guideDepth(depth?.mode, focus)));
    }
    const rack = card.shot?.techniques?.find(t=>t.id==='camera.rack-focus');
    if (rack) for (const focus of [rack.from,rack.to]) errors.push(...depthTargetErrors({focus}));
    return errors;
  }
  function depthNeeded(s) {
    const sh = s && s.shot || {}, r = sh.render || {};
    if (!PLACED(s) || !photoRoute(r.mode)) return false;
    const effect = r.mode === 'still_camera' && r.camera && r.camera.effect;
    return FOCUS_EFFECTS.includes(effect);
  }
  function checkDepths(shots, draft) {
    const out = [];
    const pictures = shots.filter(s => s && PLACED(s) && photoRoute(s.shot?.render?.mode) && !depthNeeded(s));
    const directed = pictures.filter(s => ['shallow','moderate','deep'].includes(s.shot?.depth?.mode));
    if (pictures.length >= 4 && directed.length * 4 >= pictures.length * 3)
      out.push({level:'warn', where:'storyboard', what:'camera_depth_overuse: ' + directed.length + '/' + pictures.length +
        ' shots specify depth. Remove routine focus instructions unless each changes how the audience feels or discovers a cue.'});
    shots.forEach((s, i) => {
      if (!s) return;
      const sh = s.shot || {}, d = sh.depth, r = sh.render || {};
      if (!photoRoute(r.mode)) return;
      const add = (msg, level) => out.push({ level: level || (draft ? 'later' : 'bad'), where: 'shot ' + (i + 1), what: 'shot.depth: ' + msg });
      if (d === undefined) {
        if (depthNeeded(s)) add('a still-camera focus effect needs shallow depth and a sharp subject');
        return;
      }
      const errors = validateDepth(d);
      const targets = depthTargetErrors(d);
      errors.forEach(msg => add(msg, targets.includes(msg) ? 'warn' : 'bad'));
      if (!d) return;
      const effect = r.mode === 'still_camera' && r.camera && r.camera.effect;
      if (d.mode !== 'shallow' && FOCUS_EFFECTS.includes(effect)) add(effect + ' blurs every plane but one. Choose pull, pan, push or a hold, or declare shallow');

    });
    return out;
  }
  // Only signed Flow recovery requests the previous wording, including the old reason.
  function depthText(d, historical = false) {
    if (!d || validateDepth(d, historical).length || d.mode === 'none') return '';
    if (d.mode === 'moderate') return 'Moderate depth of field: keep ' + (d.focus || d.planes.join(' and ')) +
      ' crisp throughout the action, with gentle separation from the distant background';
    if (d.mode === 'shallow' && !historical) return 'Shallow depth of field: keep ' + d.focus +
      ' crisp with natural texture and gentle separation from the surroundings';
    const intent = historical && d.reason ? '; depth intent: ' + d.reason : '';
    if (d.mode === 'shallow') return 'Shallow depth of field: only ' + d.focus + ' is sharp, everything nearer and farther falls softly out of focus' + intent;
    // "deep focus" is in neither the LTX nor the Vertex prompt guide; both read the planes spelled out front to back.
    const p = d.planes, middle = p.length > 2 ? ' through ' + p.slice(1, -1).join(' and ') + ' in the middle ground' : '';
    return 'Deep depth of field: sharp focus from ' + p[0] + ' in the foreground' + middle + ' to ' + p[p.length - 1] + ' in the background, all at once' + intent;
  }

  // Slugline cues refer to the immediately preceding scene. Match the whole cue so a
  // flashback or a time jump that merely mentions the conversation stays a separate event.
  const CONTINUOUS_TIME = /^(?:continuous|immediately after(?:wards)?|same (?:moment|conversation)|바로 이어서|곧바로|직후|연속|같은 (?:순간|대화 중)|ngay (?:sau đó|lúc đó)|liên tục|continuación|en continu|続き|紧接着)$/u;
  // A compound slugline ("같은 자리 · 바로 이어서") continues when one of its parts is a whole cue.
  const continuesTime = value => String(value || '').split(/\s*[·,、/|]\s*|\s+[-–—]\s+/).some(part => CONTINUOUS_TIME.test(part.replace(/[.!。]$/, '').trim()));

  function shotCoverageSeconds(card, fps) {
    const interval = (card.timeline?.endFrame - card.timeline?.startFrame) / fps;
    const seconds = Math.max(Number.isFinite(card.duration) ? card.duration : 0, Number.isFinite(interval) ? interval : 0);
    return seconds > 0 ? seconds : undefined;
  }

  function boundaryAction(card, lines, closing) {
    const events = Array.isArray(card?.performance) ? card.performance : [];
    const event = closing ? events.at(-1) : events[0];
    const line = event ? lines[event.group - 1] : lines.at(closing ? -1 : 0);
    const performed = event?.kind === 'action' ? event.text : line?.tts || line?.sub || line?.text;
    return [performed, card?.timeline?.action, card?.visual?.action, card?.summary].find(text);
  }

  /** Adjacent scenes in sequence order, including outlines that have no shots yet. */
  function sceneBoundaries(win, sceneTimings = []) {
    const timings = new Map(sceneTimings.map(row => [row.sceneNo, row]));
    const structure = win.STRUCTURE;
    if (!Array.isArray(structure?.scenes) || !Array.isArray(structure.sequences)) return [];
    const normalize = (value) => typeof value === 'string' ? value.normalize().trim().replace(/\s+/g, ' ').toLowerCase() : '';
    const cards = new Map(structure.scenes.filter(Boolean).map(scene => [scene.no, scene]));
    const order = structure.sequences.flatMap(sequence => Array.isArray(sequence?.scenes) ? sequence.scenes : []);
    const source = Array.isArray(win.SCENES) ? win.SCENES : [];
    const runs = order.map(no => {
      const scene = cards.get(no);
      const shots = source.filter(shot => PLACED(shot) && shot.scene === no);
      const declared = Array.isArray(scene?.speakers) && scene.speakers.every(text);
      const speakers = new Set(declared ? scene.speakers : []);
      let firstAction, lastAction;
      let identified = declared || (scene?.speakers === undefined && shots.length > 0);
      for (const shot of shots) {
        const narration = Array.isArray(shot.narration) ? shot.narration : [];
        const clip = shot.visual?.reuse?.clip || shot.visual?.clip;
        const live = shot.visual?.reuse || shot.visual?.source === 'recording';
        const transcript = live && text(clip) && Array.isArray(win.STORY?.transcripts) &&
          win.STORY.transcripts.find(row => row?.shot === source.indexOf(shot) + 1 && row.source === clip);
        const recorded = Array.isArray(transcript?.groups) ? transcript.groups : null;
        const events = Array.isArray(shot.performance) ? shot.performance : [];
        const lines = narration.length ? narration : recorded || [];
        if (shot === shots[0]) firstAction = boundaryAction(shot, lines, false);
        if (shot === shots.at(-1)) lastAction = boundaryAction(shot, lines, true);
        if (!declared && (live && !recorded && !narration.length || !Array.isArray(shot.narration) && !recorded)) identified = false;
        lines.forEach((line, index) => {
          if (!text(line?.tts) && !text(line?.sub) && !text(line?.text)) return;
          const actor = line.speaker || events.find(event => event?.group === index + 1 &&
            (event.kind === 'dialogue' || event.kind === 'narration'))?.character;
          if (text(actor)) speakers.add(actor);
          else identified = false;
        });
      }
      const geography = sceneGeography(win, no);
      const locationConflict = geography.findings.some(f => f.code === 'scene_location_conflict');
      const v2Composed = shotVideo()?.moments?.composed(win);
      const durations = shots.map(card => shotCoverageSeconds(card, scene?.videoDirection?.fps ?? 24) ??
        (v2Composed ? (shotVideo().moments.reviewTiming(card, scene, win.STORY?.language).seconds ?? undefined) : undefined));
      const seconds = durations.length && durations.every(Number.isFinite) ? durations.reduce((a, b) => a + b, 0) : null;
      return { no, exitTransition:scene?.exitTransition, firstShot:source.indexOf(shots[0]), lastShot:source.indexOf(shots.at(-1)), ...(scene?.referenceSplitFrom ? {referenceSplitFrom:scene.referenceSplitFrom} : {}), place: scene?.place, time: scene?.time, timeCue: scene?.timeCue, event: scene?.event, turn: scene?.turn,
        locationId: geography.locationId ?? null, zone:shots[0]?.shot?.location?.zoneId, endZone:shots.at(-1)?.shot?.location?.route?.at(-1)??shots.at(-1)?.shot?.location?.zoneId, locationConflict,
        firstAction: [firstAction, scene?.summary, scene?.event].find(text) ?? null,
        lastAction: [lastAction, scene?.out, scene?.summary, scene?.event].find(text) ?? null, seconds,
        shotIds: shots.map(shot => shot.id ?? null), speakers: [...speakers], speakersKnown: identified };
    });
    return runs.slice(1).map((right, index) => {
      const left = runs[index];
      const same = (a, b) => {
        const first = normalize(a), second = normalize(b);
        return first && second ? first === second : null;
      };
      const speakers = [...new Set([...left.speakers, ...right.speakers])];
      const referenceSplit = right.referenceSplitFrom && right.referenceSplitFrom === (left.referenceSplitFrom ?? left.no);
      const samePlace = left.locationConflict || right.locationConflict ? null :
        left.locationId && right.locationId ? left.locationId === right.locationId && left.endZone===right.zone : same(left.place, right.place);
      const sameTime = same(left.time, right.time);
      const timeContinues = continuesTime(normalize(right.time));
      const leftTiming = timings.get(left.no), rightTiming = timings.get(right.no);
      const comparable = row => row && ['fits', 'split_required', 'timing_unknown'].includes(row.status) && Number.isFinite(row.maxSeconds);
      const sharedRoute = comparable(leftTiming) && comparable(rightTiming) &&
        ['engine', 'model', 'resolution', 'tool', 'fps', 'maxSeconds'].every(key => leftTiming[key] === rightTiming[key]);
      const combinedSeconds = left.seconds !== null && right.seconds !== null ? Number((left.seconds + right.seconds).toFixed(9)) : null;
      const incoming = source[right.firstShot];
      const exit = left.exitTransition || (text(incoming?.transition)
        ? {transition:incoming.transition, reason:incoming.edit?.reason, continuity:incoming.edit?.continuity, transitionSeconds:incoming.edit?.transitionSeconds}
        : {transition:samePlace === false || (sameTime === false && !timeContinues) ? 'dip' : 'cut'});
      const exitSource = left.exitTransition ? 'scene' : text(incoming?.transition) ? 'legacy_shot' : 'inferred';
      return { left, right, exitTransition:exit, exitSource, samePlace, sameTime, timeContinues, combinedSeconds, maxSeconds: sharedRoute ? leftTiming.maxSeconds : null,
        reviewCandidate: !!(samePlace && (sameTime || timeContinues) && !referenceSplit), ...(referenceSplit ? {reason:'scene_character_reference_limit'} : {}),
        speakers, speakersKnown: left.speakersKnown && right.speakersKnown };
    });
  }

  // The editor joins separate clips. Two views generated in one request already share a cut.
  function joinOwner(scene, previous, shot, board) {
    if (!PLACED(shot)) return 'card';
    if (previous && PLACED(previous) && previous.scene !== shot.scene) return 'scene';
    const routing = typeof module === 'object' && module.exports ? require('./render-routing.js') : root.RENDER_ROUTING;
    const generated = card => PLACED(card) && !card.visual?.reuse && !routing?.exempt(card) &&
      (!card.shot?.render?.mode || card.shot.render.mode === 'generated_video');
    if (!generated(shot) || previous && !generated(previous)) return 'card';
    if (board && shotVideo().isShotVideo(board)) return previous ? 'editor' : 'opening';
    if (Array.isArray(scene?.parts) && scene.parts.some(part => part?.from === shot.id)) return 'part';
    const oneRequest = scene && (scene.videoDirection || scene.frames || scene.speakers || scene.parts?.length ||
      previous?.timeline || shot.timeline || shot.transitionCue);
    if (!oneRequest) return 'card';
    return previous ? 'model' : 'opening';
  }

  // Timed boards and older untimed boards keep their authored model direction.
  function modelJoin(shot) {
    if (shot.timeline) return {transition:shot.timeline.transition, transitionCue:shot.timeline.transitionCue};
    if (shot.transitionCue) return {transition:'on_cue', transitionCue:shot.transitionCue};
    return {transition:shot.transition && shot.transition !== 'cut' ? shot.transition : 'hard_cut'};
  }

  // A scene owns the edit after its final shot. Project that edit onto the next
  // card for the existing renderer. Never change the source shots or their timelines.
  function sceneExitPlan(win) {
    const joins = sceneBoundaries(win);
    const exits = new Map(), incoming = new Map(), sources = new Map();
    for (const join of joins) {
      const exit = join.exitTransition;
      exits.set(join.left.no, exit);
      sources.set(join.left.no, join.exitSource);
      if (join.right.firstShot >= 0 && join.left.lastShot >= 0)
        incoming.set(join.right.firstShot, exit);
    }
    const structure = win.STRUCTURE;
    const finalNo = Array.isArray(structure?.sequences) ? structure.sequences.flatMap(q => q?.scenes || []).at(-1) : undefined;
    const finalScene = Array.isArray(structure?.scenes) && structure.scenes.find(sc => sc?.no === finalNo);
    const ending = finalScene?.exitTransition || {transition:'end'};
    if (finalScene) {
      exits.set(finalNo, ending);
      sources.set(finalNo, finalScene.exitTransition ? 'scene' : 'inferred');
    }
    return {exits, incoming, sources, ending, finalNo};
  }

  function boundPictureBeat(shot, scene) {
    return scene?.pictureBeats?.find(beat => beat?.key === (shot.moments?.[0]?.beatKey ?? shot.pictureBeat));
  }

  // Keep the pictures and sounds on the two sides of an edit together for the director.
  function editEndpoint(shot, scene, opening, take = scene) {
    if (!shot) return null;
    const plan = shot.shot || {}, design = plan.videoDesign || {}, visual = shot.visual || {};
    const lines = Array.isArray(shot.narration) ? shot.narration : [];
    const effects = (Array.isArray(shot.sound?.effects) ? shot.sound.effects : []).filter(cue => text(cue?.sfx) || text(cue?.description));
    const fps = take?.videoDirection?.fps ?? scene?.videoDirection?.fps ?? 24;
    const starts = new Map();
    if (lines.length) {
      const acting = typeof module === 'object' && module.exports ? require('../../_shared/scene-acting.js') : root.SCENE_ACTING;
      try {
        const clock = acting.planScenePerformance({...shot, timelineFps:fps}, line => line.spokenSeconds ?? line.estimatedSeconds);
        for (const beat of clock.performance) if (beat.group) starts.set(beat.group, beat.speechStartSeconds);
      } catch {
        // An invalid performance cannot establish an onset. The performance check reports its cause.
      }
    }
    const dialogue = lines.flatMap((line, index) => {
      if (!text(line?.tts)) return [];
      const cue = line.id && shot.timeline?.dialogueCues?.find(row => row?.lineId === line.id);
      const frameTime = cue && Number.isFinite(shot.timeline?.startFrame) ? (cue.frame - shot.timeline.startFrame) / fps : null;
      const performed = starts.get(index + 1);
      const atSeconds = Number.isFinite(frameTime) && starts.has(index + 1)
        ? Math.max(frameTime, performed ?? 0, line.acting?.leadInSeconds ?? 0) : performed ?? null;
      return [{speaker:line.speaker, words:line.tts, atSeconds}];
    });
    const director = typeof module === 'object' && module.exports ? require('./scene-direction.js') : root.SCENE_DIRECTION;
    const owner = take === scene ? scene : {...scene, videoDirection:{...scene?.videoDirection, ...take?.videoDirection}};
    const direction = director.resolve(owner || {}, [shot]).shots[0];
    const pictureBeat = boundPictureBeat(shot, scene);
    const renderMode = scene?.render?.mode ?? plan.render?.mode;
    const guides = Array.isArray(visual.guideFrames) ? visual.guideFrames : [];
    const openingGuides = guides.filter(guide => guide?.triggers?.includes('opening') || guide?.cameraAnchor === 'start');
    const openingGuide = openingGuides.find(guide => guide.cameraAnchor === 'start') || openingGuides[0];
    return {scene:scene?.no, shotId:shot.id, place:scene?.place, time:scene?.time, summary:shot.summary, direction,
      pictureBeat, picture:opening ? pictureBeat?.opening || openingGuide?.picture || design.before || shot.pictureSources?.shot_reference?.opening || shot.pictureSources?.scene_start?.opening || shot.timeline?.framing : director.closingState(shot),
      openingGuides:opening ? openingGuides.map(({triggers, picture, required, cameraAnchor}) => ({triggers, picture, required, cameraAnchor})) : undefined,
      openingPositions:opening ? owner?.videoDirection?.openingPositions : undefined,
      takeComposition:opening ? owner?.videoDirection?.referenceContinuity?.opening : owner?.videoDirection?.referenceContinuity?.closing,
      subjects:visual.characters || visual.character, bystanders:visual.bystanders, expression:visual.expression,
      framing:shot.timeline?.framing || plan.size, angle:plan.angle, arrangement:plan.arrangement, composition:plan.composition,
      depth:plan.depth, eyeline:plan.eyeline, space:plan.space, cutRole:plan.cutRole, techniques:plan.techniques,
      view:visual.camera?.view, camera:visual.camera, stillCamera:plan.render?.camera,
      soundPerspective:shot.sound?.perspective ?? plan.depth?.sound,
      action:shot.timeline?.action || visual.action || design.action || boundaryAction(shot, Array.isArray(shot.narration) ? shot.narration : [], !opening), dialogue,
      sound:[shot.sound?.diegetic, design.sound, visual.audio, visual.video?.promptSource?.sound].find(text),
      openingSound:shot.openingSound, takeSound:take?.videoDirection?.sound, effects, ambience:shot.sound?.ambience, sfx:shot.sound?.sfx,
      nativeAudio:shot.sound?.audioSource !== 'speech' && visual.video?.generateAudio !== false &&
        (!renderMode || renderMode === 'generated_video'),
      fps, sourceIn:shot.edit?.in ?? 0, sourceOut:shot.edit?.out ?? null, groupedSource:!!visual.video?.groupPlan,
      recordedSound:visual.reuse?.clip || take?.videoDirection?.audio?.path || null};
  }

  function editTiming(edit) {
    if (edit.transition === 'dip' || edit.transition === 'dip:white')
      return {defaultFadePerSideSeconds:.30, maxFractionOfCard:.25, insertedHoldSeconds:0};
    return {movingHandleSeconds:edit.transitionSeconds ?? MOVING_JOIN_SECONDS[String(edit.transition || '').split(':')[0]] ?? 0};
  }

  function hasOpeningSound(direction) {
    if (!text(direction)) return false;
    // A timed cue names its sound. Put the onset in atSeconds so the prompt and editor share one clock.
    if (/\b(?:after|at|in|wait)\s+(?:a|one|two|three|[\d.]+)\s*(?:seconds?|milliseconds?|frames?|ms|s)\b|\b(?:later|afterwards|delayed|then)\b|\d\s*초|잠시 후|이후/iu.test(direction)) return false;
    return direction.split(/[,;.!?。\n]|\b(?:but|except for)\b/iu).some(part => {
      const cue = part.trim();
      if (!cue || /^(?:no\b|without\b|mute\b|none\b|silence\b|silent\b|(?:total(?:ly)?|complete(?:ly)?|dead)\s+silen|after\b|at\s+\d)/iu.test(cue)) return false;
      if (/\b(?:does not|doesn't|never) (?:ring|sound|play|start)|\b(?:inaudible|silently|muted)\b/iu.test(cue)) return false;
      if (/\b(?:is|stays|remains|falls)\s+(?:completely\s+)?silent\b|\b(?:only silence|silence only|no audible sound|there is no sound)\b/iu.test(cue)) return false;
      if (/(?:무음|정적)(?:만|이|은|으로|\s|$)|(?:소리|음악|대사|효과음|배경음)(?:가|이|은|는|을|를)?\s*(?:없|안 들|들리지 않)/u.test(cue)) return false;
      return true;
    });
  }

  function sceneEditReview(win, plan = sceneExitPlan(win), placedAudience) {
    function incomingShot(shot, scene, take, edit) {
      const endpoint = editEndpoint(shot, scene, true, take);
      if (endpoint && edit.transition === 'jcut' && placedAudience && endpoint.effects.some(effect => effect.audience))
        endpoint.placedOpeningEffects = placedAudience(shot, editTiming(edit).movingHandleSeconds);
      return endpoint;
    }
    const shots = (Array.isArray(win.SCENES) ? win.SCENES : []).filter(PLACED);
    const scenes = new Map((Array.isArray(win.STRUCTURE?.scenes) ? win.STRUCTURE.scenes : []).filter(Boolean).map(sc => [sc.no, sc]));
    const order = [...plan.exits.keys()];
    return order.map((no, i) => {
      const scene = scenes.get(no), next = scenes.get(order[i + 1]);
      const members = shots.filter(shot => shot.scene === no);
      const parts = Array.isArray(scene?.parts) ? scene.parts.filter(Boolean) : [];
      const partJoins = parts.map((part, p) => {
        const start = members.findIndex(shot => shot.id === part.from);
        const edit = part.entryTransition || {transition:'cut'};
        return {from:part.from, edit, timing:editTiming(edit), source:part.entryTransition ? 'part' : 'default',
          outgoing:editEndpoint(members[start - 1], scene, false, parts[p - 1] || scene),
          incoming:incomingShot(members[start], scene, part, edit)};
      });
      const exit = plan.exits.get(no);
      return {scene:no, nextScene:next?.no ?? null, ...exit, timing:editTiming(exit), source:plan.sources.get(no), partJoins,
        outgoing:editEndpoint(members.at(-1), scene, false, parts.at(-1) || scene),
        incoming:next ? incomingShot(shots.find(shot => shot.scene === next.no), next, next, exit) : null};
    });
  }

  // Partial outlines may still acquire a successor. Validate the final boundary at handoff.
  function sceneEditFindings(review) {
    const findings = [];
    const add = (where, code, what) => findings.push({level:'bad', where, code, what});
    function checkJoin(where, edit, timing, incoming, terminal = false) {
      if (edit.transition === 'end' ? !terminal : !TRANSITION_RE.test(edit.transition))
        add(where, 'invalid_edit', 'Choose a supported transition. Only the final scene can end directly.');
      if (!['cut','end'].includes(edit.transition) && !text(edit.reason))
        add(where, 'edit_reason_missing', 'Name what the audience sees or hears across this edit.');
      if (edit.transitionSeconds !== undefined && (!MOVING_JOIN_SECONDS[String(edit.transition).split(':')[0]] ||
          !Number.isFinite(edit.transitionSeconds) || edit.transitionSeconds < .08 || edit.transitionSeconds > .8))
        add(where, 'edit_duration_invalid', 'Only a moving join accepts transitionSeconds (0.08 to 0.80).');
      if (edit.transition === 'jcut') {
        const lead = timing.movingHandleSeconds;
        const sourceIn = incoming?.sourceIn ?? 0;
        const early = seconds => Number.isFinite(seconds) && seconds >= 0 && seconds < lead;
        const retained = seconds => Number.isFinite(seconds) && early(seconds - sourceIn) &&
          (incoming.sourceOut == null || seconds < incoming.sourceOut) && !(sourceIn && incoming.groupedSource);
        const cue = incoming?.openingSound;
        const sourceOnsets = (incoming?.dialogue ?? []).map(line => line.atSeconds);
        if (incoming?.nativeAudio && hasOpeningSound(cue?.description)) sourceOnsets.push(cue.atSeconds);
        const onsets = sourceOnsets.filter(retained).map(at => at - sourceIn)
          .concat((incoming?.placedOpeningEffects ?? []).map(effect => effect.atSeconds).filter(early));
        if (!onsets.length)
          add(where, 'jcut_audio_missing', 'Place the incoming line within the retained ' + lead + 's picture lead or save its timed native openingSound with storyboard_shot. Check source trims and confirm a grouped clip’s shot-local opening before relying on its sound.');
        else if (lead - Math.min(...onsets) + 1e-9 < 1 / incoming.fps)
          findings.push({level:'warn', where, code:'jcut_lead_review', what:'The first planned sound precedes the picture by less than one frame at ' + incoming.fps + ' fps. Listen to the join and move the sound earlier or extend the outgoing reaction if the lead must be heard.'});
      }
      // Duration prose is a prompt to compare with the renderer. A number may describe action or dialogue.
      if (timing.insertedHoldSeconds === 0 && /\d[\d.,]*\s*(?:초|秒|giây|segundos?|second(?:s|es)?|s\b)/iu.test([edit.reason,edit.continuity].join(' ')))
        findings.push({level:'warn', where, code:'dip_timing_review', what:'Compare the written duration with the two fades (default up to 0.30s per side) and zero inserted hold. Stage any longer blackout and its sound explicitly.'});
    }
    for (const row of review) {
      const where = 'scene ' + row.scene;
      if (row.source !== 'scene')
        add(where, 'scene_exit_unconfirmed', 'Confirm the outgoing edit with storyboard_apply.sceneExits. The displayed ' + row.transition + ' comes from ' + row.source + '.');
      if (row.nextScene === null && !['cut','end','dip','dip:white'].includes(row.transition))
        add(where, 'final_scene_exit', 'The final scene has no incoming story picture. Choose end, cut, dip or dip:white.');
      checkJoin(where, row, row.timing, row.incoming, row.nextScene === null);
      for (const join of row.partJoins) checkJoin(where + ' before ' + join.from, join.edit, join.timing, join.incoming);
    }
    return findings;
  }
  /** Scene joins where the depicted time moves, with what the incoming scene says the viewer sees or hears of it.
      scene.time is a card field: it reaches no frame and no soundtrack, so a move with no cue is one only the author knows. */
  function timeMoves(win) {
    return sceneBoundaries(win).filter(join => join.sameTime === false && !join.timeContinues)
      .map(join => ({ from: join.left.no, to: join.right.no, time: join.right.time, cue: text(join.right.timeCue) ? join.right.timeCue.trim() : null,
        transition: join.exitTransition.transition }));
  }
  // The video model draws one moment, so words for elapsed time or habit in what it is told reach no frame.
  const UNSEEN_TIME = /\b(?:(?:a|an|one|two|three|four|five|six|a few|few|some|several|\d+) (?:minutes?|hours?|days?|weeks?|months?|years?) (?:earlier|later|before|after|ago)|(?:minutes|hours|days|weeks|months|years) (?:later|earlier)|yesterday|tomorrow|last night|the night before|the day before|the next (?:day|morning)|for the first time|by habit|as usual|as always)\b/i;
  function unseenTimeWords(win) {
    return (win.SCENES || []).flatMap((card, index) => {
      const design = card.shot?.videoDesign || {};
      const said = [design.before, card.timeline?.action ?? design.action ?? card.visual?.action, design.after].filter(text).join(' ');
      const hit = said.match(UNSEEN_TIME);
      return hit ? [`${card.id ?? 'shot ' + (index + 1)} "${hit[0]}"`] : [];
    });
  }
  /** timeMoves() and unseenTimeWords() as the lines a writing tool prints. Counts of the plan as written, never targets. */
  function timeDigest(win) {
    if (win.STORY?.authoring !== 'story-first' && !shotVideo().isShotVideo(win)) return [];
    const moves = timeMoves(win), words = unseenTimeWords(win), lines = [];
    const bare = moves.filter(move => !move.cue);
    if (moves.length) lines.push(`time moves at ${moves.length} of ${sceneBoundaries(win).length} scene joins (into scene ${moves.map(move => `${move.to} by ${move.transition}`).join(', ')})` +
      (bare.length ? ` — no timeCue for scene ${bare.map(move => move.to).join(', ')}: the time field never reaches the screen, so story_scene timeCue names what the viewer sees or hears (a changed prop, light, clothes with a prop picture of their own, a line)`
        : ' — each names its cue'));
    if (words.length) lines.push(`shot sentences name time the picture cannot show: ${words.join(' · ')} — the model draws one moment; show the change (light, clothes, a prop) or drop the words`);
    const crowded = actionLoad(win).filter(shot => shot.seconds - shot.duration > 0.5);
    if (crowded.length) lines.push(`shots whose action outruns their length: ${crowded.map(shot => `${shot.id} about ${shot.seconds} s of movement in ${shot.duration} s`).join(' · ')} — cut a beat, let the cut carry a walk, or lengthen the shot`);
    return lines;
  }
  // ponytail: a verb count, not a motion model. 0.6 s a movement, another 0.6 s when it covers ground, 0.3 s a counted
  // step; set where two cold readers called shots overfull on one board (learn_it bookshop-club-r2, 2026-12-03), never
  // checked against a render. Parallel actions of two people still add up. Words that are as often a noun or an
  // adjective (open, close, stop, drop, tip, rest, lift) count only in the -s form a third-person action uses.
  const MOVEMENT = /\b(?:walks?|runs?|goes|comes|follows?|crosses|steps (?:in|out|back|across|closer|forward|away|toward|up|down|round|to)|turns?|takes?|pulls?|pushes|slides?|lifts|opens|closes|zips?|unzips?|reach(?:es)?|puts?|lays?|picks?|gives?|nods?|bows?|ducks?|waves?|blows?|squeezes?|glances?|stops|stares?|swallows?|rises?|backs (?:in|out|away|up|off)|leaves?|enters?|sits?|drops|hugs?|smooths?|flicks?|bites?|tips|presses?|pass(?:es)?|carries|draws?|brings?|rests|lets?|kneels?|crouches?|leans?|switch(?:es)?)\b/gi;
  const COVERS_GROUND = /\b(?:walks?|runs?|goes|comes|follows?|crosses|steps (?:in|out|back|across|closer|forward|away|toward|up|down|round|to))\b/gi;
  const COUNT = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };
  function actionLoad(win) {
    return (win.SCENES || []).flatMap((card, index) => {
      const action = card.timeline?.action ?? card.shot?.videoDesign?.action ?? card.visual?.action;
      if (!text(action) || typeof card.duration !== 'number') return [];
      const counted = /\b(two|three|four|five|six|seven|eight|\d+) (?:quick )?steps?\b/gi;
      const steps = [...action.matchAll(counted)].reduce((sum, hit) => sum + (COUNT[hit[1].toLowerCase()] || Number(hit[1])), 0);
      const verbs = action.replace(counted, '');
      const seconds = Math.round(((verbs.match(MOVEMENT) || []).length * 0.6 + (verbs.match(COVERS_GROUND) || []).length * 0.6 + steps * 0.3) * 10) / 10;
      return [{ id: card.id ?? `shot ${index + 1}`, duration: card.duration, seconds }];
    });
  }

  // Shot boards can arrive without a story-first marker or location sheets.
  // Never assume an unknown location is continuous, or force a reverse angle to merge.
  function continuityReviews(win, sceneNo, sceneTimings, joinContext) {
    if (!shotVideo().moments.composed(win)) return [];
    const cards = win.SCENES || [];
    const scenes = new Map((win.STRUCTURE?.scenes || []).map(s=>[s.no,s]));
    const reserved = new Set();
    return sceneBoundaries(win,sceneTimings).flatMap(join => {
      const {left,right,exitTransition,sameTime,samePlace,timeContinues} = join;
      const inScope = sceneNo == null || left.no === sceneNo || right.no === sceneNo;
      const merge = join.reviewCandidate && left.shotIds.length === 1 && right.shotIds.length === 1;
      if (!inScope && !merge) return [];
      if (join.reason || left.locationConflict || right.locationConflict || samePlace === false ||
          sameTime === false && !timeContinues || exitTransition.transition !== 'cut') return [];
      const pair = [cards[left.lastShot],cards[right.firstShot]];
      if (!pair.every(s=>s?.moments?.length && shotVideo().isGeneratedShot(scenes.get(s.scene),s) &&
          !shotVideo().moments.supplied(s))) return [];
      const boundary = pair[1].boundaryBefore;
      if (boundary?.kind === 'time_cut' || text(boundary?.keepCutReason) || shotVideo().moments.protectsVisualJoin(...pair)) return [];
      const known = join.reviewCandidate;
      if (!known && (left.shotIds.length !== 1 || right.shotIds.length !== 1)) return [];
      const sameState = (pair[0].shot?.location?.endStateId ?? pair[0].shot?.location?.stateId);
      if (sameState && pair[1].shot?.location?.stateId && sameState !== pair[1].shot.location.stateId) return [];
      const lengths = pair.map(s=>shotVideo().moments.reviewTiming(s,scenes.get(s.scene),win.STORY?.language).seconds);
      if (!lengths.every(n=>n>0)) return !inScope ? [] : [{level:'warn',code:'shot_continuity_review',where:'scene ' + right.no,
        what:'shot_continuity_review: rehearse ' + pair.map(s=>s.id).join(' and ') + ' before deciding on a cut.'}];
      const combinedSeconds = Number((lengths[0]+lengths[1]).toFixed(9));
      const assessment=shotVideo().moments.joinAssessment(pair,sceneTimings,joinContext);
      if (lengths[0]+lengths[1] > assessment.limit+1e-9) return [];
      // Reserve before filtering to a scene. A scoped read of C must not
      // propose B + C after the complete read has already demanded A + B.
      if (merge) {
        if (pair.some(card=>reserved.has(card))) return [];
        pair.forEach(card=>reserved.add(card));
      }
      if (!inScope) return [];
      if (assessment.provisional) joinContext?.unverified?.(pair);
      if (merge) return [{level:'bad',code:'shot_merge_candidate',where:'scene ' + right.no,
        what:'shot_merge_candidate: ' + pair.map(s=>s.id).join(' → ') + ' (' + combinedSeconds +
          's). Stage this exchange in one shot with one prompt. To retain the cut give boundaryBefore.keepCutReason on the incoming card.'}];
      return [{level:'warn',code:'shot_continuity_review',where:'scene ' + right.no,
        what:'shot_continuity_review: ' + pair.map(s=>s.id).join(' → ') + ' (' + combinedSeconds +
          's). ' + (known ? '' : 'Verify place and elapsed time first. ') +
          'Can one view show the action and its response? Compare a shared composition with the new evidence revealed by the cut. Keep a necessary reverse angle.'}];
    });
  }

  function sceneBoundaryFindings(win, sceneTimings, joinContext) {
    if (win.STORY?.authoring !== 'story-first') return continuityReviews(win,undefined,sceneTimings,joinContext);
    // A merged scene is generated in parts under one call's ceiling. On a shot-video board every shot stays its own call.
    const shotCalls = shotVideo().isShotVideo(win);
    const reviews = continuityReviews(win,undefined,sceneTimings,joinContext);
    return reviews.concat(sceneBoundaries(win, sceneTimings).filter(join => join.reviewCandidate &&
      !reviews.some(f=>f.where === 'scene ' + join.right.no)).map(join => ({
      level: 'warn', code: 'scene_boundary_review', where: 'scene ' + join.right.no, ...(shotCalls ? {} : {maxSeconds: join.maxSeconds}),
      what: `scene_boundary_review: scenes ${join.left.no} and ${join.right.no}. End: ${join.left.lastAction ?? 'unknown'} Opening: ${join.right.firstAction ?? 'unknown'} ` +
        `Combined duration: ${join.combinedSeconds === null ? 'unknown' : join.combinedSeconds + 's'}. Same place and continuous time: is this one event? If so, merge the scenes` +
        (shotCalls ? '; each shot stays its own call.' : ' and generate a long one in parts.') })));
  }

  function check(win, opts) {
    const out = [];
    const bad = (where, what) => out.push({ level: 'bad', where, what });
    const later = (where, what) => out.push({ level: 'later', where, what });
    const warn = (where, what) => out.push({ level: 'warn', where, what });
    const cameraRule = opts && opts.draft ? later : bad;
    const performanceStory = win.STORY && win.STORY.version === 'story-v2';
    // A story-first shot with no authored performance reads from its action and lines (story-performance.js).
    const shotEvents = ((typeof module === 'object' && module.exports ? require('./story-performance.js') : root.StoryPerformance) || {}).shotEvents;
    const performedEvents = s => (shotEvents ? shotEvents(win, s) : Array.isArray(s.performance) ? s.performance : []).map(e => {
      if (!e || typeof e !== 'object') return '';
      if (e.kind === 'action') return e.text;
      if (!['dialogue', 'narration'].includes(e.kind) || !Number.isInteger(e.group) || e.group < 1) return '';
      const group = (Array.isArray(s.narration) ? s.narration : [])[e.group - 1];
      return group && (group.tts || group.sub);
    }).filter(text);
    const shots = Array.isArray(win.SCENES) ? win.SCENES : [];
    const shotIds = new Map();
    shots.forEach((shot, i) => {
      const id = shot && shot.id;
      if (id === undefined) return; // Legacy readers accept absent IDs; writers assign them.
      if (typeof id !== 'string' || !/^s\d{4,}$/.test(id)) {
        bad('shot ' + (i + 1), 'id: expected s followed by at least four digits (for example s0001)');
        return;
      }
      const first = shotIds.get(id);
      if (first !== undefined) bad('shot ' + (i + 1), `id: duplicate ${id} (already used by shot ${first})`);
      else shotIds.set(id, i + 1);
    });
    const placed = shots.map((s, i) => ({ s, no: i + 1 })).filter(x => PLACED(x.s));
    out.push(...checkEyelines(shots, opts && opts.draft));
    out.push(...checkCompositions(shots, opts && opts.draft));
    out.push(...checkDepths(shots, opts && opts.draft));
    const st = win.STRUCTURE;

    if (st === undefined) {
      warn('structure', 'no window.STRUCTURE — sequences and scenes are labels on shots only. New boards write it (scenes-schema §structure); storyboard_apply writes it for you');
      return out;
    }
    if (!st || typeof st !== 'object' || Array.isArray(st)) { bad('structure', 'window.STRUCTURE is not an object'); return out; }
    if (st.version !== VERSION && st.version !== 'structure-v2') bad('structure', `STRUCTURE.version must be "${VERSION}"`);
    if (!Array.isArray(st.scenes) || !st.scenes.length) { bad('structure', 'STRUCTURE.scenes is empty — a board has at least one scene'); return out; }
    if (!Array.isArray(st.sequences) || !st.sequences.length) { bad('structure', 'STRUCTURE.sequences is empty — a board has at least one sequence, even when it has only one'); return out; }

    // ── scenes ──
    const byNo = new Map();
    st.scenes.forEach((sc, i) => {
      const where = 'scene ' + (sc && posInt(sc.no) ? sc.no : '#' + (i + 1));
      if (!sc || typeof sc !== 'object') { bad(where, 'a scene is an object'); return; }
      if (!posInt(sc.no)) bad(where, 'scene.no is a positive integer');
      else if (byNo.has(sc.no)) bad(where, 'scene.no repeats — one number, one scene');
      else byNo.set(sc.no, sc);
      if (!text(sc.place)) bad(where, 'scene.place is empty — one place (the slugline\'s location)');
      if (!text(sc.time)) bad(where, 'scene.time is empty — one continuous stretch of time (낮 · 밤 · 새벽 …)');
      if (!text(sc.event)) bad(where, 'scene.event is empty — the one thing that happens in this scene');
      const ch = sc.charge;
      if (!ch || typeof ch !== 'object') bad(where, 'scene.charge {open, close} names the value at both ends (+ / −)');
      else {
        if (CHARGES_OPEN.indexOf(ch.open) === -1) bad(where, 'scene.charge.open is "+" or "-"');
        if (CHARGES_CLOSE.indexOf(ch.close) === -1) bad(where, 'scene.charge.close is "+", "-", "++" (deeper into +) or "--" (deeper into −)');
        else if (!performanceStory && ch.open === ch.close)
          warn(where, `charge ${ch.open} → ${ch.close}: the same value at both ends is a nonevent — flip it, deepen it ("${ch.open}${ch.open}"), or fold this scene into another (scenario-craft §2)`);
      }
      if (!text(sc.turn)) bad(where, 'scene.turn is empty — say what flipped between the open and the close');
      if (sc.out !== undefined && !text(sc.out)) bad(where, 'scene.out, when written, is the sentence the scene goes out on');
      if (text(sc.place) && SCREEN_RE.test(sc.place))
        warn(where, `place "${sc.place.trim()}" names a picture — a diagram, chart or slide is a shot inside the scene of the story it explains, not a place of its own (scenes-schema §structure)`);
      if (text(sc.event) && SUMMARY_RE.test(sc.event.trim()) && !(performanceStory && /에게.{0,60}보여\s?준/.test(sc.event)))
        warn(where, `event "${sc.event.trim()}" says what the viewer learns, not what happens — one subject, one verb, something that happens on screen (리더가 셋을 소집한다)`);
      else if (text(sc.event) && CHAIN_RE.test(sc.event) && bare(sc.event).length >= 18)
        warn(where, 'event chains two actions — one subject, one verb; the second action is the next scene when the value turned there, or a shot of this scene when it did not');
      if (text(sc.turn) && text(sc.event) && overlap(sc.turn, sc.event) >= 0.6)
        warn(where, 'turn repeats event — turn names the value that flipped (모른다 → 안다 · 불안 → 안심), in different words from the event');
      else if (text(sc.turn) && SUMMARY_RE.test(sc.turn.trim()))
        warn(where, `turn "${sc.turn.trim()}" ends on an awareness verb — name the value that flipped, not that something was revealed`);
    });
    if (!performanceStory && st.scenes.length >= 3 && st.scenes.every(sc => sc && sc.charge && typeof sc.charge === 'object')) {
      const tally = new Map();
      st.scenes.forEach(sc => { const k = sc.charge.open + '→' + sc.charge.close; tally.set(k, (tally.get(k) || 0) + 1); });
      const [topK, topN] = [...tally.entries()].sort((a, b) => b[1] - a[1])[0];
      if (topN === st.scenes.length || (st.scenes.length >= 4 && topN * 3 >= st.scenes.length * 2))
        warn('structure', `${topN} of ${st.scenes.length} scenes turn ${topK} — a metronome; the swing changes size and direction from scene to scene (scenario-craft §2)`);
    }
    const studio = st.scenes.filter(sc => sc && text(sc.place) && STUDIO_RE.test(sc.place));
    if (studio.length && studio.length < st.scenes.filter(sc => sc && text(sc.place)).length)
      studio.forEach(sc => warn('scene ' + sc.no, `place "${sc.place.trim()}" is a studio while other scenes have real places — an explanation stretch is anchored to a real place its facts live in (the label on the shelf, the lab bench, the counter) or to the scene it explains; a studio is a place only when the whole board lives there (scenes-schema §structure rule 2)`));

    // ── sequences ──
    const ids = new Set();
    const owned = new Map();
    const order = [];
    const anchored = st.sequences.some(q => q?.fromShot != null);
    const editorial = anchored ? sequenceRanges(win) : {ranges:[], findings:[]};
    out.push(...editorial.findings, ...replayReferences(win));
    st.sequences.forEach((q, i) => {
      const where = 'sequence ' + (q && text(q.id) ? q.id : '#' + (i + 1));
      if (!q || typeof q !== 'object') { bad(where, 'a sequence is an object'); return; }
      if (!text(q.id)) bad(where, 'sequence.id is empty');
      else if (ids.has(q.id)) bad(where, 'sequence.id repeats');
      else ids.add(q.id);
      if (!text(q.title)) bad(where, 'sequence.title is empty — the heading the approval page draws');
      else if (st.sequences.some((o, j) => j !== i && o && compact(o.title) === compact(q.title)))
        warn(where, `sequence.title "${q.title.trim()}" repeats another sequence's — the shot label \`sequence\` and the approval page find a sequence by its title, so two alike draw the wrong purpose`);
      if (!text(q.purpose) && q.steps?.goal && st.version==='structure-v2') { /* derived from performed goal */ }
      else if (!text(q.purpose)) bad(where, 'sequence.purpose is empty — one purpose binds its scenes; two purposes are two sequences');
      else if (SUMMARY_RE.test(q.purpose.trim()))
        warn(where, `purpose "${q.purpose.trim()}" says what the viewer learns — write the tension the stretch carries (셋을 한 팀으로 만든다), not a delivery`);
      else if (text(q.question) && overlap(q.purpose, q.question) >= 0.6)
        warn(where, 'purpose repeats question with the ending changed — purpose is what the stretch does, question is what it holds open');
      else if (CHAIN_RE.test(q.purpose) && bare(q.purpose).length >= 18)
        warn(where, 'purpose chains two actions — one main verb; what the stretch does is one movement (반대를 딛고 낸다 is 세상에 낸다, the 딛고 is a scene)');
      else if (PAIR_OBJ_RE.test(q.purpose))
        warn(where, `purpose "${q.purpose.trim()}" binds two objects with 와/과 — two things to deliver are two purposes; write the one value the stretch moves (rule 8, P0-4)`);
      if (q.question !== undefined && !text(q.question)) bad(where, 'sequence.question, when written, is the dramatic question this stretch opens');
      else if (!performanceStory && text(q.question) && ((q.question.match(ASK_RE) || []).length >= 2 || CHAIN_RE.test(q.question) || PARALLEL_RE.test(q.question)))
        warn(where, `question "${q.question.trim()}" asks two things — a sequence holds one question open and pays one; the other half is a second sequence's question, or a shot's info`);
      if (!Array.isArray(q.scenes) || (!q.scenes.length && !text(q.fromShot))) { bad(where, 'sequence.scenes lists the scene numbers it binds, in playback order'); return; }
      q.scenes.forEach(no => {
        if (!byNo.has(no)) bad(where, `sequence.scenes names scene ${no}, which STRUCTURE.scenes does not define`);
        else if (owned.has(no)) bad(where, `scene ${no} is in two sequences — a scene belongs to one`);
        else owned.set(no, q);
        order.push(no);
      });
      if (q.payoff !== undefined) {
        if (!posInt(q.payoff)) bad(where, 'sequence.payoff is the number of the scene that answers the question');
        else if (!(anchored ? editorial.ranges.find(r => r.id === q.id)?.sceneNumbers : q.scenes)?.includes(q.payoff)) bad(where, `sequence.payoff names scene ${q.payoff}, which is outside this sequence`);
      }
      if (text(q.question) && q.payoff === undefined && !q.answerEvent)
        warn(where, 'sequence.question opened with no payoff scene — every loop names its payer (scenario-craft §5)');
      if (posInt(q.payoff) && q.scenes.length >= 2 && q.payoff === q.scenes[0])
        warn(where, `payoff is scene ${q.payoff}, the sequence's first — a question answered on arrival is the cover's hook, not this sequence's; the sequence question is the one its later scenes pay`);
      if (!performanceStory && !anchored && st.sequences.length >= 2 && q.scenes.length === 1)
        warn(where, 'one scene — a sequence is scenes bound by one purpose; a single scene is a scene of its neighbour\'s sequence, or the sequence is missing its other scenes');
      if (!performanceStory && text(q.question)) {
        const spoken = placed.filter(x => q.scenes.indexOf(x.s.scene) !== -1)
          .map(x => (x.s.narration || []).map(seg => seg && (seg.tts || seg.sub) || '').join(' ')).join(' ');
        if (spoken && overlap(q.question, spoken) < 0.5)
          warn(where, `question "${q.question.trim()}" is not asked in this sequence's narration — a question the viewer never hears is not open; ask it in a shot, or write the one the shots actually raise`);
        else if (spoken && !placed.some(x => q.scenes.indexOf(x.s.scene) !== -1 && (x.s.narration || []).some(seg => seg && ASKED_RE.test(String(seg.tts || seg.sub || '')))))
          warn(where, `no line in this sequence is a question (…까요 · …나요 · ?) — the question is asked out loud by a shot, not paraphrased as a statement (rule 8)`);
        else if (posInt(q.payoff) && q.scenes.length >= 2) {
          // The line that asks it has to come before the payoff scene — a question first heard in the payoff has no scene left to pay it.
          const asked = placed.filter(x => q.scenes.indexOf(x.s.scene) !== -1)
            .map(x => ({ no: x.s.scene, v: Math.max(...(x.s.narration || []).map(seg => overlap(q.question, seg && (seg.tts || seg.sub) || ''))) }))
            .filter(e => e.v >= 0.5);
          if (asked.length && asked.every(e => q.scenes.indexOf(e.no) >= q.scenes.indexOf(q.payoff)))
            warn(where, `question "${q.question.trim()}" is first heard in scene ${asked[0].no}, the payoff scene or after it — the line that opens the question sits in a scene before the payoff; a question the last shot throws to the viewer is shot.share, not the sequence question (rule 8)`);
        }
        const cq = win.COMPREHENSION && win.COMPREHENSION.question;
        if (st.sequences.length === 1 && text(cq) && overlap(q.question, cq) < 0.3)
          warn(where, `question "${q.question.trim()}" is not COMPREHENSION.question ("${String(cq).trim()}") — when an episode has one sequence, it holds the episode's question; two different questions means one of them is not asked or not paid (rule 8)`);
      }
      // The payoff is where the answer lands — another scene saying markedly more of it is the tell.
      const answer = win.COMPREHENSION && win.COMPREHENSION.answer;
      const branches = win.COMPREHENSION && Array.isArray(win.COMPREHENSION.branches) ? win.COMPREHENSION.branches : [];
      if (posInt(q.payoff) && text(q.question) && st.sequences.length >= 2) {
        const br = branches.find(b => b && text(b.question) && overlap(b.question, q.question) >= 0.3);
        const payShot = br && posInt(br.pay) ? placed.find(x => x.no === br.pay) : null;
        if (payShot && payShot.s.scene !== q.payoff)
          warn(where, `payoff is scene ${q.payoff} but COMPREHENSION.branches says this question pays in shot ${br.pay}, which sits in scene ${payShot.s.scene} — one ledger; the payoff is the scene where the answer completes, not a later scene that comments on it (rule 8)`);
      }
      if (!performanceStory && posInt(q.payoff) && text(answer) && st.sequences.length === 1) {
        const linesOf = no => placed.filter(x => x.s.scene === no)
          .map(x => (x.s.narration || []).map(seg => seg && (seg.tts || seg.sub) || '').join(' ')).join(' ');
        const paid = overlap(answer, linesOf(q.payoff));
        const best = q.scenes.map(no => ({ no, v: overlap(answer, linesOf(no)) })).sort((a, b) => b.v - a.v)[0];
        if (best && best.no !== q.payoff && paid < 0.3 && best.v >= paid + 0.15)
          warn(where, `payoff is scene ${q.payoff} but scene ${best.no}'s lines say the answer — the payoff is the scene whose lines complete COMPREHENSION.answer; when the answer lands earlier, cut that scene at its turn (rule 4) rather than moving the payoff later`);
        else {
          // Clause by clause: an answer whose first clause a scene before the payoff already says has been paid early.
          const clauses = String(answer).split(/[,，]|\s(?:그래서|그리고|그런데)\s|(?<=[가-힣])고\s/).map(c => c.trim()).filter(c => bare(c).length >= 6);
          const early = clauses.map(c => { const bestC = q.scenes.map(no => ({ no, v: overlap(c, linesOf(no)) })).sort((a, b) => b.v - a.v)[0]; return { c, bestC, atPay: overlap(c, linesOf(q.payoff)) }; })
            .filter(e => e.bestC && q.scenes.indexOf(e.bestC.no) < q.scenes.indexOf(q.payoff) && e.bestC.v >= 0.6 && e.atPay < e.bestC.v - 0.15);
          if (clauses.length >= 2 && early.length)
            warn(where, `"${early[0].c}" — a clause of COMPREHENSION.answer — is said in scene ${early[0].bestC.no}, before the payoff scene ${q.payoff}, and the payoff's lines do not say it — the answer is paid where it completes; a question the first scene answers is the cover's, not the sequence's (rule 8)`);
        }
      }
    });
    byNo.forEach((sc, no) => { if (!owned.has(no)) bad('scene ' + no, 'belongs to no sequence — every scene sits in exactly one'); });
    {
      const brs = win.COMPREHENSION && Array.isArray(win.COMPREHENSION.branches) ? win.COMPREHENSION.branches : [];
      brs.forEach((b, i) => {
        if (!b || !text(b.question) || !posInt(b.open)) return;
        const sh = placed.find(x => x.no === b.open);
        if (!performanceStory && sh && overlap(b.question, (sh.s.narration || []).map(seg => seg && (seg.tts || seg.sub) || '').join(' ')) < 0.3)
          warn('window.COMPREHENSION.branches[' + i + ']', `open says shot ${b.open} but that shot's lines do not ask "${String(b.question).trim().slice(0, 24)}…" — open is the shot whose line raises the branch question (scenario-craft §5)`);
      });
      const cq = win.COMPREHENSION && win.COMPREHENSION.question;
      if (st.sequences.length >= 2 && text(cq) && !st.sequences.some(q => text(q.question) && overlap(q.question, cq) >= 0.3))
        warn('structure', `COMPREHENSION.question "${String(cq).trim()}" is held by no sequence — on a long-form board one sequence's question is the episode's, the others are its branches (rule 8)`);
    }
    out.push(...sceneBoundaryFindings(win, opts?.sceneTimings, opts?.joinContext));
    order.forEach((no, i) => {
      if (win.STORY?.authoring === 'story-first') return;
      const prev = i ? byNo.get(order[i - 1]) : null, cur = byNo.get(no);
      if (prev && cur && text(prev.place) && text(prev.time) && text(cur.place) && text(cur.time) && compact(slugOf(prev)) === compact(slugOf(cur))
          && !(text(prev.event) && text(cur.event) && overlap(prev.event, cur.event) < 0.3 && text(prev.turn) && text(cur.turn) && overlap(prev.turn, cur.turn) < 0.3))
        warn('scene ' + no, `follows scene ${order[i - 1]} on the same slugline ("${slugOf(cur)}") — one scene, unless the value turned and a second event began there; then event and turn have to say so, and a new subject or a new slide is not that`);
    });
    if (!anchored && byNo.size === 1 && st.sequences.length > 1) bad('structure', 'one scene cannot span two sequences');

    // ── shots against the structure ──
    const shotScenes = [];
    placed.forEach(({ s, no }) => {
      const where = 'shot ' + no;
      if (s.scene === undefined) { bad(where, 'no `scene` — every shot in the playback line points at a STRUCTURE scene'); return; }
      const sc = byNo.get(s.scene);
      if (!sc) { bad(where, `scene ${s.scene} is not in STRUCTURE.scenes`); return; }
      shotScenes.push(s.scene);
      if (s.sceneSlug !== undefined && text(sc.place) && text(sc.time) && compact(s.sceneSlug) !== compact(slugOf(sc)))
        bad(where, `sceneSlug "${s.sceneSlug}" differs from scene ${s.scene} ("${slugOf(sc)}") — sync it, or drop the field and let the structure own it`);
      const owner = editorial.ranges.find(r => r.numbers?.includes(no) ?? (r.first <= no && no <= r.last)) || owned.get(s.scene);
      if (owner && s.sequence !== undefined && compact(s.sequence) !== compact(owner.title))
        bad(where, `sequence "${s.sequence}" differs from this shot's sequence ("${owner.title}")`);
    });
    if (!placed.length) return out;

    // The playback line groups shots by scene, and its scene order is the sequence order.
    const storyFirst = win.STORY && win.STORY.authoring === 'story-first';
    const timeMoved = new Map(storyFirst ? timeMoves(win).map(move => [move.to, move]) : []);
    const runs = [];
    shotScenes.forEach(no => { if (!runs.length || runs[runs.length - 1] !== no) runs.push(no); });
    const seen = new Set();
    runs.forEach(no => {
      if (seen.has(no)) bad('scene ' + no, 'its shots are split by another scene — a return to a place later is a new scene number (one continuous time)');
      seen.add(no);
    });
    const expected = order.filter(no => seen.has(no));
    if (expected.join(',') !== runs.filter((no, i) => runs.indexOf(no) === i).join(','))
      bad('structure', `shots play the scenes as ${runs.join(' → ')} but the sequences list them as ${order.join(' → ')} — one order`);
    byNo.forEach((sc, no) => { if (!seen.has(no)) warn('scene ' + no, 'has no shot — a scene with nothing to show is a note, not a scene'); });

    // ── coverage inside a scene (directing-grammar §6 rules 1–3 and 11, scenario-craft §2, §13) ──
    const groups = new Map();
    placed.forEach(x => { if (byNo.has(x.s.scene)) (groups.get(x.s.scene) || groups.set(x.s.scene, []).get(x.s.scene)).push(x); });
    // Text equality is metadata evidence, not proof that two performances are redundant.
    const infos = [];
    placed.forEach(x => {
      const k = x.s.shot && x.s.shot.info;
      if (!text(k)) return;
      const twin = infos.find(e => compact(e.k) === compact(k));
      if (twin) warn('shot ' + x.no, `repeated shot.info text from shot ${twin.no}; compare the complete performances and viewpoints before changing either boundary`);
      else infos.push({ k, no: x.no });
    });
    const lastNo = runs[runs.length - 1];
    const spokenOf = x => (x.s.narration || []).map(seg => seg && (seg.tts || seg.sub) || '').join(' ');
    placed.forEach(x => {
      if (performanceStory) return; // Event-grounded review owns meaning, dialogue and visual subtext.
      const segs = (x.s.narration || []).map(seg => seg && (seg.tts || seg.sub) || '').filter(text);
      const k = x.s.shot && x.s.shot.info;
      const staged = text(k) && /^연출\s?[—–-]/.test(k.trim());
      if (segs.length >= 2) {
        const asks = segs.filter(seg => ASKED_RE.test(seg));
        if (asks.length && asks.length < segs.length && x.s.beat !== 'hook')
          warn('shot ' + x.no, `a question to the viewer and a statement in one shot ("${asks[0].trim().slice(0, 24)}…") — that is two shots (rule 10)`);
      }
      if (text(k) && bare(k).length >= 12 && segs.length && !staged) {
        const own = overlap(k, segs.join(' '));
        const idx = placed.indexOf(x);
        const neigh = [placed[idx - 1], placed[idx + 1]].filter(Boolean).filter(y => y.s.scene === x.s.scene).map(y => overlap(k, (y.s.narration || []).map(seg => seg && (seg.tts || seg.sub) || '').join(' ')));
        if (neigh.length && Math.max(...neigh) >= own + 0.05 && Math.max(...neigh) >= 0.35)
          warn('shot ' + x.no, `shot.info "${k.trim().slice(0, 36)}…" fits a neighbour shot's lines better than its own — the info is what this shot's line says; move the info to the shot that says it, or say it here (rule 10)`);
      }
      const scO = byNo.get(x.s.scene);
      const segsNoOut = segs.filter(seg => !(scO && text(scO.out) && bare(seg) === bare(scO.out)));
      if (text(k) && bare(k).length >= 6 && segs.length && !staged && overlap(k, (segsNoOut.length ? segsNoOut : segs).join(' ')) < 0.1)
        warn('shot ' + x.no, `shot.info "${k.trim().slice(0, 40)}…" shares almost nothing with the shot's own lines — the shot's lines say its info; when the picture carries it, the info starts with "연출 —" (rule 10)`);
      const sc = byNo.get(x.s.scene);
      if (text(k) && sc && text(sc.out) && overlap(k.replace(/^연출\s?[—–-]\s?/, ''), sc.out) >= 0.4)
        warn('shot ' + x.no, `shot.info repeats the scene's out — the out is the bridge and not the shot's one new thing; info names what the shot adds before it, and a "연출 —" info names no fact the out carries (rule 7)`);
      if (text(k) && !staged && segs.length) {
        const nums = (k.match(/\d+(\.\d+)?/g) || []);
        const said = segs.join(' ');
        const missingNum = nums.find(n => said.indexOf(n) === -1 && !/[가-힣]/.test(n));
        if (missingNum && !/(한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|스물|서른|마흔|쉰|예순|백|천|만|억|이십|삼십|사십|오십|육십|칠십|팔십|구십)\s?(초|분|시간|개|명|원|배|퍼센트|킬로|미터|센티|그램|피피엠|년|시|살)/.test(said))
          warn('shot ' + x.no, `shot.info carries the number ${missingNum} and the shot's lines do not say it — a number the viewer must take is said (or read on a statistic screen); an info with a figure no line gives is a note (rule 10)`);
      }
      if (text(k) && bare(k).length >= 18 && CHAIN_RE.test(k.replace(/^연출\s?[—–-]\s?/, '')) && segs.length >= 2)
        warn('shot ' + x.no, `shot.info "${k.trim().slice(0, 40)}…" chains two things under a shot that speaks ${segs.length} lines — one shot, one new thing; a "연출 —" that stages two curiosities is two shots as much as two facts are (rule 10)`);
      if (staged && segs.length && bare(k).length >= 30 && overlap(k.replace(/^연출\s?[—–-]\s?/, ''), segs.join(' ')) >= 0.3)
        warn('shot ' + x.no, `shot.info starts "연출 —" but goes on to state what the line says ("${k.trim().slice(0, 36)}…") — "연출 —" marks an info the picture carries; when the line carries a fact, the info is that fact without the prefix (rule 10)`);
      if (text(k) && !staged && INFO_DELIVERY_RE.test(k.trim()) && overlap(k, segs.join(' ')) < 0.35)
        warn('shot ' + x.no, `shot.info "${k.trim().slice(0, 40)}…" hides a delivery verb under "…는 것" and the lines do not say it — info is the fact the line says, not what the shot does (rule 10)`);
      if (text(k) && !staged && SUMMARY_RE.test(k.trim()))
        warn('shot ' + x.no, `shot.info "${k.trim().slice(0, 40)}…" ends on a delivery verb — info is the fact the viewer takes, not what the shot does; a shot whose job is staging starts its info with "연출 —" (rule 10)`);
      if (segs.length && MEASURE_RE.test(segs.join(' ')) && x.s.shot && x.s.shot.infoType && ['statistic', 'timeline', 'principle'].indexOf(x.s.shot.infoType) === -1 && x.s.shot.render && x.s.shot.render.mode === 'generated_video')
        warn('shot ' + x.no, `a measured value in the lines on a generated_video shot with infoType "${x.s.shot.infoType}" — a number the viewer must read is a statistic on an HTML screen, never video (scenes-schema §shot.infoType)`);

    });
    placed.forEach((x, i) => {
      (x.s.narration || []).map(seg => seg && (seg.tts || seg.sub) || '').filter(text).forEach(line => {
        for (let j = 0; j < i; j++) {
          if (x.s.beat === 'cta' && j === 0) continue; // the hand-back may echo the cover (rule 7)
          const k = placed[j].s.shot && placed[j].s.shot.info;
          if (text(k) && bare(line).length >= 10 && overlap(k, line) >= 0.6) {
            warn('shot ' + x.no, `line "${line.trim()}" says again what shot ${placed[j].no}'s info already gave — a shot says one new thing; drop the line, or the new fact in it is this shot's info (rule 10)`);
            break;
          }
        }
      });
    });
    // A hook that names a thing no other shot ever returns to is a promise the board dropped.
    if (placed.length >= 5 && placed[0].s.beat === 'hook') {
      const hk = placed[0].s.shot && placed[0].s.shot.info;
      if (text(hk) && !/^연출\s?[—–-]/.test(hk.trim()))
        warn('shot ' + placed[0].no, `the cover's info does not start with "연출 —" — the cover stages the question and names which drip pays it (연출 — 전개 #1이 버튼 사실을 댄다); a fact written as the cover's info is a fact a later shot then repeats (SKILL §4)`);
      const rest = placed.slice(1).map(x => spokenOf(x) + ' ' + (x.s.shot && x.s.shot.info || '') + ' ' + (x.s.shot && x.s.shot.space && x.s.shot.space.layout || '')).join(' ');
      const STOP = /^(그리고|그런데|근데|그래서|이거|이건|이게|그거|저거|뭐|왜|어떻게|언제|어디|누가|정말|진짜|사실|오늘|지금|여러분|우리|제가|내가|저는|나는|하나|둘|셋|이제|다시|아직|바로|정도|때문|얼마|어떤|무슨|모든|같은|이런|저런|그런|어느|한번|한\s?번|딱|좀|더|다|잘|안|못|또)$/;
      const words = spokenOf(placed[0]).split(/[\s,.!?…]+/).map(w => w.replace(/(에서는|에서|으로는|으로|이라고|라고|까지|부터|처럼|보다|이랑|랑|은|는|이|가|을|를|도|의|에|로|와|과|만|요)$/, '')).filter(w => /^[가-힣]{2,}$/.test(w) && !STOP.test(w) && !/(까|요|어|아|지|다|는|던|세|해|게|면|니|죠|긴|은|간|서|고|며|을|일|내내|동안|마다|처럼|보다|정도|밖에|조차|이나|이면|라면|였|았|었|겠)$/.test(w));
      const promise = bare((placed[0].s.shot && placed[0].s.shot.info || '') + ' ' + (placed[0].s.title || ''));
      const dropped = [...new Set(words)].filter(w => promise.indexOf(w) !== -1 && bare(rest).indexOf(w) === -1 && !words.some(o => o !== w && o.indexOf(w) !== -1 && bare(rest).indexOf(o) !== -1));
      if (dropped.length)
        warn('shot ' + placed[0].no, `the hook names "${dropped.slice(0, 3).join('·')}" and no later shot's line, info or layout returns to it — a hook is a promise; the thing it names is paid by a shot or leaves the hook (scenario-craft §5)`);
    }
    {
      const stagedN = placed.filter(x => x.s.shot && text(x.s.shot.info) && /^연출\s?[—–-]/.test(x.s.shot.info.trim())).length;
      if (placed.length >= 8 && stagedN * 2 > placed.length)
        warn('structure', `${stagedN} of ${placed.length} shots carry a "연출 —" info — the prefix is for a shot whose picture carries its one thing; when the line carries a fact, the info is that fact, and a board that stages half its shots has hidden its facts from the ledger (rule 10)`);
    }
    const takeaway = win.COMPREHENSION && win.COMPREHENSION.takeaway;
    if (!performanceStory && text(takeaway) && placed.length >= 5) {
      const best = Math.max(0, ...placed.map(x => bare(spokenOf(x)).length >= 4 ? overlap(takeaway, spokenOf(x)) : 0));
      const raw = String(takeaway).split(/[\s,.!?…]+/).filter(Boolean);
      const strip = w => w.replace(/(이에요|예요|이에|예|에서는|에서|으로는|으로|이라고|라고|까지|부터|처럼|보다|이랑|랑|은|는|이|가|을|를|도|의|에|로|와|과|만|요)$/, '');
      const nounish = w => /^[가-힣]{2,}$/.test(w) && !/(까|요|어|아|지|다|는|던|세|해|게|면|니|죠|긴|은|간|서|고|며|을|일|였|았|었|겠|든|면서)$/.test(w) && !/^(하나|둘|셋|넷|다섯|여섯|일곱|여덟|아홉|열|우리|이제|그냥|기본|오늘|지금|사실|정말|진짜|작은|같은|이런|그런|모든|다른)$/.test(w);
      const toks = raw.map(strip);
      const nouns = toks.filter(w => nounish(w) && w.length >= 4)
        .concat(raw.slice(0, -1).map((w, i) => (w === toks[i] && w.length === 2 && nounish(w) && toks[i + 1].length === 2 && nounish(toks[i + 1])) ? w + toks[i + 1] : '').filter(Boolean));
      const allSaid = bare(placed.map(spokenOf).join(' '));
      const missingNoun = nouns.find(w => allSaid.indexOf(w) === -1);
      if (best >= 0.25 && missingNoun)
        warn('structure', `COMPREHENSION.takeaway names "${missingNoun}" and no line says it — the takeaway is a line the viewer hears; the thing it names is said, or the takeaway is written in the words the shots say (rule 7)`);
      if (best < 0.25)
        warn('structure', `COMPREHENSION.takeaway "${takeaway.trim()}" is said by no shot — the takeaway is a line the viewer hears, in the last scene as a rule; write the one the shots actually say, or give the last scene the shot that says it`);
    }
    if (!performanceStory && groups.size === 1 && placed.length >= 5)
      warn('structure', `${placed.length} shots in one scene — the whole episode has no cut point; a story in one place still breaks where the value turns (scenes-schema §structure rule 4)`);
    // A scene whose place an earlier scene already laid out with a wide needs no wide of its own —
    // the viewer still holds the room (directing-grammar §6 rule 2).
    const seenWidePlace = new Set();
    const intentionalCrossings = [];
    groups.forEach((xs, no) => {
      const where = 'scene ' + no;
      const sc = byNo.get(no);
      const placeKey = sc && text(sc.place) ? compact(sc.place) : null;
      const placeKnown = placeKey && seenWidePlace.has(placeKey);
      const isScreen = x => x.s.shot && x.s.shot.render && EXPLAIN_MODES.indexOf(x.s.shot.render.mode) !== -1;
      const pics = xs.filter(x => !isScreen(x));
      const sizes = new Set(pics.map(x => framingOf(x.s).size).filter(Boolean));
      if (!performanceStory && xs.length === 1 && placed.length >= 5 && groups.size >= 2)
        warn(where, `one shot — coverage is two sizes per scene, a wide and a close; give it a second shot or fold it into a neighbour (scenes-schema §grammar units)`);
      else if (!performanceStory && xs.length >= 2 && pics.length === 1 && placed.length >= 5)
        warn(where, `one picture shot and ${xs.length - 1} explanation screen(s) — an explanation screen's size frames the drawing and fills neither slot; coverage is two picture sizes, a wide and a close (rule 9)`);
      else if (!performanceStory && xs.length >= 2 && sizes.size) {
        if (!WIDE.some(z => sizes.has(z)) && !placeKnown)
          warn(where, `${pics.length} picture shots and no wide (${WIDE.join('·')}) — coverage is two sizes per scene, a wide that sets the place and a close; an explanation screen's ls is not the wide (directing-grammar §6.1–2)`);
        if (!CLOSE.some(z => sizes.has(z)))
          warn(where, `${pics.length} picture shots and no close (${CLOSE.join('·')}) — coverage is two sizes per scene, a wide and a close that pays the moment (directing-grammar §6.1–3)`);
        const tight = pics.filter(x => ['cu', 'choker', 'ecu'].includes(framingOf(x.s).size)).length;
        if (tight >= 2)
          warn(where, `${tight} close-ups (cu·choker·ecu) in one scene — a scene pays its moment once with one close-up; the rest is the wide, the mediums and inserts (directing-grammar §6.3)`);
      }
      if (placeKey && WIDE.some(z => sizes.has(z))) seenWidePlace.add(placeKey);
      pics.forEach(x => {
        const sz = framingOf(x.s).size, lay = x.s.shot?.space?.layout;
        if (['els', 'ls', 'ws'].indexOf(sz) !== -1 && lay && TIGHT_LAYOUT_RE.test(lay) && !/전신|전경|멀리|배경|풍경|넓|방\s?전체|가게\s?전체|서 있|앉아 있/.test(lay))
          warn('shot ' + x.no, `size "${sz}" but the layout is a close view ("${lay.trim().slice(0, 30)}…") — the size is what the frame shows; a wide labelled on a close-up does not set the place (rule 9)`);
      });
      const resolver = typeof module === 'object' && module.exports ? require('./scene-direction.js') : root.SCENE_DIRECTION;
      const scopes = sc?.directionDefaults?.axis && resolver?.resolve(sc, xs.map(x => x.s)).shots;
      const locked = xs.map((x, i) => ({ x, line: scopes && !x.s.shot?.lineNeutral && !isScreen(x) ? scopes[i].axis?.value : x.s.shot?.space?.line }))
        .filter(row => text(row.line)).map(row => ({ x: row.x, line: compact(row.line) }));
      // A crossing the loop below has judged sound — the only kind that excuses the 30° rule.
      const validCrossings = new Set();
      const crossed = new Set();
      if (locked.length >= 2) {
        let previous = locked[0].line, previousNo = locked[0].x.no;
        locked.slice(1).forEach(({ x, line }) => {
          const crossing = x.s.shot && x.s.shot.lineCrossing;
          if (line === previous) {
            previousNo = x.no;
            if (crossing !== undefined) {
              crossed.add(x.no);
              bad('shot ' + x.no, 'shot.lineCrossing is set but space.line did not change — record it on the first shot from the new side');
            }
            return;
          }
          if (!crossing || typeof crossing !== 'object') {
            if (crossing !== undefined) { crossed.add(x.no); bad('shot ' + x.no, 'shot.lineCrossing is an object { method, from, to, reason }'); }
            cameraRule('shot ' + x.no, `space.line changes from "${previous}" to "${line}" — declare shot.lineCrossing with camera_move, subject_move, neutral or intentional`);
            previous = line; previousNo = x.no;
            return;
          }
          crossed.add(x.no);
          const faults = out.length;
          if (LINE_CROSSING_METHODS.indexOf(crossing.method) === -1)
            bad('shot ' + x.no, 'shot.lineCrossing.method is camera_move, subject_move, neutral or intentional');
          if (compact(crossing.from) !== previous || compact(crossing.to) !== line)
            bad('shot ' + x.no, `shot.lineCrossing.from/to must name "${previous}" → "${line}"`);
          if (!text(crossing.reason))
            bad('shot ' + x.no, 'shot.lineCrossing.reason says what makes the new side legible');
          if (crossing.method === 'neutral') {
            const bridge = xs.find(y => typeof crossing.bridgeShot === 'string' ? y.s.id === crossing.bridgeShot : y.no === crossing.bridgeShot);
            if (!bridge || bridge.no >= x.no || bridge.no <= previousNo || !(bridge.s.shot && bridge.s.shot.lineNeutral === true))
              bad('shot ' + x.no, `a neutral crossing names a bridgeShot between the last shot on the old side (${previousNo}) and this shot, with shot.lineNeutral true`);
          } else if (crossing.bridgeShot !== undefined) {
            bad('shot ' + x.no, 'bridgeShot belongs only to a neutral crossing');
          }
          if (crossing.method === 'intentional') intentionalCrossings.push(x.no);
          if (out.length === faults) validCrossings.add(x.no);
          previous = line; previousNo = x.no;
        });
      }
      // A crossing on a shot the loop never reached — no line of its own, or the scene's first
      // line — has nothing to cross from and is a finding, never an escape.
      xs.forEach(x => {
        if (!(x.s.shot && x.s.shot.lineCrossing !== undefined) || crossed.has(x.no)) return;
        bad('shot ' + x.no, text(x.s.shot.space && x.s.shot.space.line)
          ? 'shot.lineCrossing on the first shot with a line — there is no earlier side to cross from'
          : 'shot.lineCrossing needs space.line on the same shot — it names the side this shot is on');
      });
      xs.forEach(x => {
        const neutral = x.s.shot && x.s.shot.lineNeutral;
        if (neutral !== undefined && neutral !== true)
          bad('shot ' + x.no, 'shot.lineNeutral is true when the shot sits on the axis');
        if (neutral === true && x.s.shot && x.s.shot.space && text(x.s.shot.space.line))
          bad('shot ' + x.no, 'a neutral shot has no space.line — it bridges the two sides instead of claiming either one');
      });

      /* `shot.angle` is height, not a horizontal turn. A risky cut therefore records a
         bearing within the selected semicircle, changes size by two ranks, or names the
         action that hides the edit. */
      const picture = x => x.s.type !== 'broll' && x.s.type !== 'outro' && !(x.s.shot && x.s.shot.render && EXPLAIN_MODES.indexOf(x.s.shot.render.mode) !== -1);
      xs.forEach((x, i) => {
        if (!i || !picture(xs[i - 1]) || !picture(x)) return;
        const prev = xs[i - 1];
        const prevFrame = framingOf(prev.s), nextFrame = framingOf(x.s);
        const prevRank = SIZE_RANK[prevFrame.size], rank = SIZE_RANK[nextFrame.size];
        const subjectOf = card => card.visual?.camera?.view?.subjectId || card.visual?.camera?.view?.subject;
        const previousSubject = subjectOf(prev.s), nextSubject = subjectOf(x.s);
        if (previousSubject && nextSubject) {
          if (compact(previousSubject) !== compact(nextSubject)) return;
        } else {
          const firstCast = castOf(prev.s), nextCast = castOf(x.s);
          if (firstCast?.length && nextCast?.length && !firstCast.some(id => nextCast.includes(id))) return;
          if (prevFrame.arrangement !== nextFrame.arrangement || prevFrame.cutRole !== nextFrame.cutRole || prevFrame.viewpoint !== nextFrame.viewpoint) return;
        }
        if (prevRank === undefined || rank === undefined) return;
        if (Math.abs(prevRank - rank) >= 2) return;
        if (validCrossings.has(x.no)) return;
        const a = prev.s.shot && prev.s.shot.coverage;
        const b = x.s.shot && x.s.shot.coverage;
        if (b && text(b.action)) return;
        if (!a || !b || !Number.isFinite(a.azimuth) || !Number.isFinite(b.azimuth)) {
          cameraRule('shot ' + x.no, 'this adjacent picture cut changes size by less than two steps — set shot.coverage.azimuth on both shots, or name the action that carries this cut');
          return;
        }
        if (a.azimuth < 0 || a.azimuth > 180 || b.azimuth < 0 || b.azimuth > 180)
          bad('shot ' + x.no, 'shot.coverage.azimuth is 0–180 degrees inside the selected side of the axis');
        else if (Math.abs(a.azimuth - b.azimuth) < 30)
          bad('shot ' + x.no, `camera azimuth changes ${Math.abs(a.azimuth - b.azimuth)}° — change it by at least 30°, change size by two steps, or cut on the written action`);
      });
      // The out-line is spoken — it is the last sentence of the scene's last shot, not a planning note.
      const last = xs[xs.length - 1];
      const segs = performanceStory ? performedEvents(last.s) : (last.s.narration || []).map(seg => seg && (seg.tts || seg.sub) || '').filter(text);
      const said = bare(segs.join(' '));
      if (sc && text(sc.out) && said && comparable(sc.out, said)) {
        const o = bare(sc.out);
        if (said.indexOf(o) === -1)
          warn(where, performanceStory ? `out "${sc.out.trim()}" is absent from the last shot's ordered performance (shot ${last.no}) — reference its final action or speech event, not author intent`
            : `out "${sc.out.trim()}" is not said in the scene's last shot (shot ${last.no}) — out is the spoken sentence the scene goes out on, written verbatim, not a note (scenario-craft §13)`);
        else if (!said.endsWith(o))
          warn(where, `out "${sc.out.trim()}" is said in shot ${last.no} but the shot goes on after it — out is the last sentence the scene's last shot says; end the shot on it or move the lines that follow`);
      }
      if (sc && text(sc.out) && segs.length) {
        const lastSeg = bare(segs[segs.length - 1]);
        const o = bare(sc.out);
        if (said.endsWith(o) && lastSeg !== o)
          warn(where, `out "${sc.out.trim()}" is not the last sentence of shot ${last.no} word for word — verbatim means the segment and the out are the same string`);
      }
      const spokenAll = xs.map(x => (x.s.narration || []).map(seg => seg && (seg.tts || seg.sub) || '').join(' ')).join(' ');
      const performanceEvents = performanceStory ? xs.flatMap(x => performedEvents(x.s)) : [];
      const deliveredAll = performanceStory ? performanceEvents.join(' ') : spokenAll;
      const feels = xs.map(x => x.s.shot && x.s.shot.feel).filter(text);
      const spokenOfShot = x => (x.s.narration || []).map(seg => seg && (seg.tts || seg.sub) || '').join(' ');
      // V2 can imply a value in silent acting: lexical absence does not prove absent meaning.
      // Still flag absent performance and explicitly reversed event evidence, including one-shot turns.
      if (performanceStory) {
        if (!performanceEvents.length) warn(where, 'story-v2 scene has no readable ordered performance events — supply actions or resolved speech before reviewing its turn');
        if (sc && text(sc.turn) && sc.turn.includes('→')) {
          const poles = sc.turn.split('→').map(t => t.trim()).filter(text);
          if (poles.length === 2) {
            const hits = poles.map(pole => performanceEvents.map((event, i) => overlap(pole, event) >= 0.5 ? i : -1).filter(i => i >= 0));
            if (hits.every(list => list.length) && Math.min(...hits[0]) > Math.max(...hits[1]))
              warn(where, `turn "${sc.turn.trim()}" has reversed evidence in ordered performance — the closing pole appears before the opening pole; review the actions and attributed speech in playback order (rule 6)`);
          }
        }
      }
      if (!performanceStory && sc && text(sc.turn) && sc.turn.indexOf('→') !== -1) {
        const poles = sc.turn.split('→').map(t => t.trim()).filter(text);
        if (poles.length === 2) {
          const sa = signOf(poles[0]), sb = signOf(poles[1]);
          if (sa && sb && sa === sb)
            warn(where, `turn "${sc.turn.trim()}" has both poles on the ${sa} side — a turn is X → not-X on one axis; two feelings of the same sign are a deepening, and the value that flipped is still unnamed (rule 6)`);
          if (/\d/.test(poles[1]) || /\d/.test(poles[0]))
            warn(where, `turn "${sc.turn.trim()}" has a number for a pole — a pole is a value (모른다·안다·불안·안심), a number filled in is the event again (rule 6)`);
        }
        const feelHeads = feels.map(f => String(f).split(/\s[—–-]\s|—/)[0].trim());
        if (poles.length === 2 && poles.every(pole => overlap(pole, spokenAll) < 0.15) && poles.every(pole => overlap(pole, feels.join(' ')) >= 0.25))
          warn(where, `turn "${sc.turn.trim()}" lives only in the feel column — no line of this scene says either pole; a turn the viewer never hears is a note, and copying two feel heads into the turn is not a turn (rule 6)`);
        else if (poles.length === 2 && poles.some(pole => overlap(pole, spokenAll) < 0.15 && feelHeads.some(h => h && overlap(pole, h) >= 0.9)))
          warn(where, `a pole of turn "${sc.turn.trim()}" is a feel head copied word for word and no line says it — write the pole in the words a shot speaks (rule 6)`);
        if (poles.length === 2) {
          poles.forEach(pole => {
            if (bare(pole).length >= 10 && xs.some(x => overlap(pole, spokenOfShot(x)) >= 0.55 && bare(spokenOfShot(x)).length >= bare(pole).length))
              warn(where, `pole "${pole}" is a line lifted from a shot, not a value — a pole is the value in a few words (경고 무시 · 사고 확인), and two characters' lines pasted as poles are a speaker change, not a flip (rule 6)`);
          });
        }
        // A two-shot scene on a one-sentence-a-shot board has no line between the opening line
        // and the out, so the second pole can only sit in the out — the rule needs a third line.
        if (poles.length === 2 && sc && text(sc.out) && xs.length > 2) {
          const stem2 = v => { const b = bare(v); return b.length >= 5 ? b.slice(0, -2) : b.length >= 3 ? b.slice(0, -1) : b; };
          const notOut = xs.map(spokenOfShot).filter(text).map(bare).map(b => b.replace(bare(sc.out), ''));
          if (stem2(poles[1]) && bare(sc.out).indexOf(stem2(poles[1])) !== -1 && !notOut.some(b => b.indexOf(stem2(poles[1])) !== -1))
            warn(where, `the second pole "${poles[1]}" is said only in the out — the out is the bridge into the next scene; the pole the scene closes on is said by a line before it (rule 6)`);
        }
        if (poles.length === 2) {
          const stem = v => { const b = bare(v); return b.length >= 5 ? b.slice(0, -2) : b.length >= 3 ? b.slice(0, -1) : b; };
          const both = xs.map(spokenOfShot).filter(text).find(line => { const b = bare(line); return stem(poles[0]) && stem(poles[1]) && b.indexOf(stem(poles[0])) !== -1 && b.indexOf(stem(poles[1])) !== -1; });
          if (both)
            warn(where, `both poles of turn "${sc.turn.trim()}" sit in one line ("${both.trim().slice(0, 30)}…") — a flip said in one breath is not heard; the first pole belongs to an earlier line and the second to a later one (rule 6)`);
          const p0full = bare(poles[0]);
          const p0 = p0full.length >= 5 ? p0full.slice(0, -2) : p0full; // stem: 얼어버린다 → 얼어버 matches 얼어버리거든요
          const hit = xs.map(spokenOfShot).filter(text).find(line => {
            const b = bare(line), i0 = b.indexOf(p0);
            if (i0 === -1) return false;
            const after = b.slice(i0 + p0.length, i0 + p0.length + 8), before = b.slice(Math.max(0, i0 - 8), i0);
            return /아니|않|없/.test(after) || /안그러면|않으면|아니면|없으면|안하면|못하면|그랬다면|했다면/.test(before);
          });
          const firstLine = (xs[0].s.narration || []).map(seg => seg && (seg.tts || seg.sub) || '').filter(text).join(' ');
          if (hit && p0 && !(bare(firstLine).indexOf(p0) !== -1 && hit !== firstLine && overlap(poles[0], firstLine) >= 0.5))
            warn(where, `the first pole "${poles[0]}" appears only denied or as a what-if ("안 그러면 …", "…가 아니라") in "${hit.trim().slice(0, 30)}…" — the scene has to open on the first pole as a fact and flip later; a pole named only to be ruled out was never the open (rule 6)`);
        }
        const half = Math.ceil(xs.length / 2);
        const headXs = xs.slice(0, half), tailXs = xs.slice(xs.length - half);
        const bag = ys => ys.map(x => spokenOfShot(x) + ' ' + (x.s.shot && x.s.shot.feel || '')).join(' ');
        poles.forEach((pole, i) => {
          const zone = i === 0 ? headXs : tailXs;
          if (overlap(pole, bag(zone)) < 0.25) {
            if (overlap(pole, spokenAll + ' ' + feels.join(' ')) < 0.25)
              warn(where, `turn's "${pole}" is in no line or feel of this scene — both poles of a turn are carried by the scene's own shots; a pole flipped in an earlier scene is not this scene's turn (rule 6)`);
            else
              warn(where, `turn's "${pole}" is carried only by the ${i === 0 ? 'later' : 'earlier'} shots — the first pole is where the scene opens and the last pole where it closes; a turn read backwards is not this scene's (rule 6)`);
          }
        });
      }
      else if (!performanceStory && sc && text(sc.turn) && xs.length >= 2)
        warn(where, `turn "${sc.turn.trim()}" has no → — write the turn as 앞 → 뒤 in the words the shots use (의심 → 확신), so each pole can be found in a line of this scene; a turn no shot speaks is a turn the viewer never gets (rule 6)`);
      const gazes = xs.filter(x => x.s.shot && x.s.shot.space && PERSON_RE.test(String(x.s.shot.space.layout || '') + ' ' + String(x.s.shot.space.facing || '')) && GAZE_RE.test(String(x.s.shot.space.facing || '').replace(CAMERA_RE, '')));
      const pictured = xs.filter(x => x.s.shot && x.s.shot.space && text(x.s.shot.space.layout));
      const peopled = pictured.filter(x => PERSON_RE.test((x.s.shot.space.layout + ' ' + (x.s.shot.space.facing || '')).replace(NO_PERSON_RE, '')));
      if (!locked.length && pictured.length >= 2 && peopled.length >= 2 && !gazes.length)
        warn(where, `${peopled.length} picture shots with a person and no space.line — a person and what they handle or look at across two shots fix the 180° line on the first shot that has them (rule 10)`);
      if (locked.length && peopled.length && !peopled[0].s.shot.lineNeutral && !locked.some(row => row.x === peopled[0]))
        warn(where, `space.line is written on a later shot but not on shot ${peopled[0].no}, the first picture shot with a person — the line is fixed on the first shot that has them and kept (rule 10)`);
      if (gazes.length && !locked.length && pictured.length >= 2)
        warn(where, `shot ${gazes[0].no}'s facing has someone looking at something ("${String(gazes[0].s.shot.space.facing).trim()}") but no shot of the scene writes space.line — two people, or a person and what they look at, fix the 180° line on the scene's first shot (rule 10)`);
      if (!performanceStory && sc && sc.charge && feels.length) {
        const first = signOf(feels[0]);
        if (first && first !== sc.charge.open)
          warn(where, `charge.open "${sc.charge.open}" but the first shot's feel reads "${feels[0]}" (${first}) — open is the value the scene's first shot says and feels, not the reverse of the last scene's close`);
        else {
          const firstLines = signRaw(spokenOfShot(xs[0]));
          if (firstLines && firstLines !== sc.charge.open)
            warn(where, `charge.open "${sc.charge.open}" but the first shot's lines read ${firstLines} ("${spokenOfShot(xs[0]).trim().slice(0, 40)}…") — open is what the first shot says as well as feels (rule 6)`);
        }
        let flips = 0, prevSign = '';
        // The hand-back (beat:cta) returns to the cover's frame; its feel is the viewer's, not this scene's swing.
        xs.filter(x => x.s.beat !== 'cta').map(x => x.s.shot && x.s.shot.feel).filter(text).forEach(f => { const g = signOf(f); if (g && prevSign && g !== prevSign) flips++; if (g) prevSign = g; });
        const lastSign = signOf(feels[feels.length - 1]);
        if (lastSign && sc.charge.close && lastSign !== String(sc.charge.close)[0])
          warn(where, `charge.close "${sc.charge.close}" but the last shot's feel reads "${feels[feels.length - 1]}" (${lastSign}) — close is the value the scene's last shot says and feels; a scene that ends on the harm has closed on "-" (rule 6)`);
        if (sc.charge.close) {
          // The out is the bridge into the next scene and does not count; the lines before it do.
          const o = text(sc.out) ? bare(sc.out) : '';
          const before = segs.filter(seg => bare(seg) !== o).join(' ');
          const lineSign = signRaw(before);
          if (lineSign && lineSign !== String(sc.charge.close)[0])
            warn(where, `charge.close "${sc.charge.close}" but the last shot's lines before the out read ${lineSign} ("${before.trim().slice(0, 40)}…") — close is what the last shot says as well as feels; a scene whose last line names the harm has closed on "-" (rule 6)`);
        }
        if (xs.length >= 3 && flips >= 2)
          warn(where, `the feel flips sign ${flips} times across ${xs.length} shots — a scene turns once; cut at the second turn (rule 4), explanation shots included`);
      }
      if (sc && text(sc.time) && MOMENT_RE.test(sc.time.trim()) && SPAN_RE.test(spokenAll))
        warn(where, `time "${sc.time.trim()}" is one moment but the lines speak of a span (내내·동안·마다) — a repeated action is one scene and time is the span it covers (rule 3)`);
      const layoutsAll = xs.map(x => x.s.shot && x.s.shot.space ? [x.s.shot.space.layout, x.s.shot.space.frame].filter(text).join(' ') : '').join(' ');
      const visualActions = performanceStory ? xs.map(x => x.s.visual && x.s.visual.action || '').filter(text).join(' ') : '';
      if (sc && text(sc.event) && !comparable(sc.event, layoutsAll + ' ' + deliveredAll + ' ' + visualActions)) { /* another script: nothing to match by words */ }
      else if (sc && text(sc.event) && pictured.length && overlap(sc.event, layoutsAll + ' ' + deliveredAll + ' ' + visualActions) < 0.3)
        warn(where, performanceStory ? `event "${sc.event.trim()}" has no matching layout, visual action or ordered performance — check the event against the actual shot plans (rule 5)`
          : `event "${sc.event.trim()}" is drawn by no shot — no layout or line of this scene shows it; the event is the one thing that happens on screen, so a shot shows it or the event is what a shot shows (rule 5)`);
      else if (sc && text(sc.event) && pictured.length >= 2 && comparable(sc.event, layoutsAll + ' ' + visualActions) && overlap(sc.event, layoutsAll + ' ' + visualActions) < 0.2)
        warn(where, `event "${sc.event.trim()}" is spoken but no picture layout of the scene draws it — the event happens on screen; a layout shows the action, or the event is the action a layout shows (rule 5)`);
      xs.filter(isScreen).forEach(x => {
        const k = x.s.shot.info;
        const others = xs.filter(y => y !== x).map(spokenOfShot).join(' ');
        if (sc && text(k) && text(sc.event) && overlap(k, (sc.event + ' ' + (sc.turn || '') + ' ' + (sc.place || ''))) < 0.12)
          warn('shot ' + x.no, `an explanation screen whose info shares nothing with scene ${no}'s event, turn or place — a screen is a shot of the scene whose event it explains; a neighbour line that reads the screen's numbers back does not make it one (rule 2)`);
        else if (sc && text(k) && text(sc.event) && overlap(k, (sc.event + ' ' + (sc.turn || ''))) < 0.15 && overlap(k, others) < 0.3)
          warn('shot ' + x.no, `an explanation screen whose info shares nothing with scene ${no}'s event, turn or lines — a screen is a shot of the scene whose event it explains; a fact no scene's event explains gets the scene where it was made, or goes (rule 2)`);
      });
      if (sc && text(sc.time) && SPAN_RE.test(sc.time) && !SPAN_RE.test(spokenAll + ' ' + layoutsAll) && !/반복|몽타주|여러\s?번|번째|다시|또/.test(spokenAll + ' ' + layoutsAll))
        warn(where, `time "${sc.time.trim()}" is a span but no shot draws it — a span needs a shot that shows the repetition or the time passing (a montage, three tries, a date card); otherwise the shots are one moment and belong to the scene of that moment (rule 3)`);
      const prevNo = runs[runs.indexOf(no) - 1];
      const prevSc = prevNo !== undefined ? byNo.get(prevNo) : null;
      // A story-first scene says its own cue; the layout heuristics below read boards that carry space.layout.
      const moved = storyFirst && timeMoved.get(no);
      if (moved && !moved.cue)
        warn(where, `time "${String(moved.time).trim()}" moves on from scene ${moved.from} but no timeCue says what the viewer sees or hears of it — a changed prop, light, clothes with a prop picture of their own or a line; the time field, a transition effect and drawn text reach nobody (rule 3)`);
      if (!text(sc && sc.timeCue) && sc && prevSc && text(sc.time) && text(prevSc.time) && compact(sc.place) === compact(prevSc.place) && compact(sc.time) !== compact(prevSc.time) && pictured.length) {
        const lay = String(pictured[0].s.shot.space.layout) + ' ' + String(pictured[0].s.shot.space.frame || '');
        const t = sc.time.trim();
        if ((NIGHT_RE.test(t) && !NIGHT_CUE_RE.test(lay)) || (MORNING_RE.test(t) && !NIGHT_RE.test(t) && !MORNING_CUE_RE.test(lay)))
          warn(where, `time "${t}" breaks from scene ${prevNo}'s "${prevSc.time.trim()}" in the same place, but shot ${pictured[0].no}'s layout shows no time (a lamp, a dark window, morning light, a clock) — a transition effect is not evidence of time (rule 3)`);
      }
      if (sc && !text(sc.timeCue) && text(sc.time) && ELAPSED_RE.test(sc.time) && pictured.length && !pictured.some(x => ELAPSED_CUE_RE.test(String(x.s.shot.space.layout) + ' ' + String(x.s.shot.space.frame || ''))))
        warn(where, `time "${sc.time.trim()}" says time has passed but no picture layout of the scene shows it (a date card, a clock, dust, a changed object) — a retrospective line does not move the time (rule 3)`);
      if (sc && text(sc.place) && groups.size >= 2) {
        const mine = compact(sc.place);
        byNo.forEach((o, ono) => {
          if (ono !== no && text(o.place)) {
            const theirs = compact(o.place);
            if (theirs.length > mine.length && theirs.indexOf(mine) === 0)
              warn(where, `place "${sc.place.trim()}" is the stem of scene ${ono}'s "${o.place.trim()}" — one is an umbrella over the other, or the longer one is a picture label (마당 땅속) rather than a place a shot shows; two scenes in one place break by rule 4 and keep the place (rule 1)`);
          }
        });
      }
      if (sc && text(sc.place) && UMBRELLA_RE.test(sc.place.trim()) && groups.size >= 2)
        warn(where, `place "${sc.place.trim()}" is an umbrella, not a slugline — the slugline is the place a shot actually shows (거실, not 집 안); a place that covers other scenes' places cannot tell whether the place changed (rule 1)`);
      if (sc && no === lastNo && sc.out === undefined && groups.size >= 2)
        warn(where, 'the last scene has no out — its out is the hand-back to the cover, the line the episode ends on (scenario-craft §5, §7)');
    });
    if (intentionalCrossings.length > 2)
      bad('episode', `${intentionalCrossings.length} intentional 180° crossings on shots ${intentionalCrossings.join(', ')} — confusion is an accent, at most two per episode`);

    // A pole the previous scene already flipped is not this scene's turn (rule 6).
    runs.forEach((no, i) => {
      if (!i) return;
      const cur = byNo.get(no), prev = byNo.get(runs[i - 1]);
      if (!cur || !prev || !text(cur.turn) || !text(prev.turn) || cur.turn.indexOf('→') === -1 || prev.turn.indexOf('→') === -1) return;
      const c0 = cur.turn.split('→')[0].trim(), pp = prev.turn.split('→').map(t => t.trim());
      if (bare(c0).length >= 2 && pp.some(pole => bare(pole).length >= 2 && (overlap(c0, pole) >= 0.6 || bare(pole) === bare(c0))))
        warn('scene ' + no, `turn opens on "${c0}", a pole scene ${runs[i - 1]} already turned on — a pole that flipped in the previous scene is not this scene's turn; name the value this scene's own event moves (rule 6)`);
    });
    // An out calls the next scene: a next scene that opens on a list number was not called (rule 7).
    runs.forEach((no, i) => {
      if (i === 0) return;
      const first = (groups.get(no) || [])[0];
      const seg = first && (first.s.narration || []).map(g => g && (g.tts || g.sub) || '').filter(text)[0];
      if (seg && ENUM_RE.test(seg.trim()))
        warn('scene ' + no, `opens on "${seg.trim().slice(0, 20)}…" — a list number is not a 그런데/그래서; the previous scene's out is the line that calls this one, and this scene's first line answers it (rule 7)`);
      const prevSc = byNo.get(runs[i - 1]);
      if (seg && prevSc && text(prevSc.out) && bare(seg).length >= 8 && overlap(prevSc.out, seg) >= 0.6)
        warn('scene ' + no, `its first line repeats scene ${runs[i - 1]}'s out ("${seg.trim().slice(0, 24)}…") — the out calls the next scene and the next scene answers it; saying it twice is a repeat, not a bridge (rule 7)`);
    });
    const total = placed.reduce((n, x) => n + (Number(x.s.duration) || 0), 0);
    if (String(win.FORMAT || '').indexOf('long') !== -1 && st.sequences.length < 2 && placed.length >= 10)
      warn('structure', 'one sequence on a long-form board — give each question its own sequence, a mini-movie with its own payoff; one sequence over ten minutes is a short\'s structure stretched (scenes-schema §structure field table)');
    if (!performanceStory && String(win.FORMAT || '').indexOf('long') !== -1 && groups.size < 8 && placed.length >= 10)
      warn('structure', `${groups.size} scenes on a long-form board — a 10-minute long-form holds 8–15; a stretch that is one scene per chapter has not been cut at its turns (rule 9)`);
    if (!performanceStory && total && total <= 90 && groups.size >= 5)
      warn('structure', `${groups.size} scenes in ${Math.round(total)}s — a 45–75s short holds two to four; keep a separate scene for each filming location even when the episode needs more scenes`);
    // Legacy narrated boards use a feel curve. On a performed board the same mood can carry new evidence.
    if (performanceStory) return out;
    let run = 0, prev = '';
    placed.forEach(({ s, no }) => {
      const f = compact(s.shot && s.shot.feel);
      run = f && f === prev ? run + 1 : 1;
      prev = f;
      if (run === 3) warn('shot ' + no, 'three shots in a row on the same feel — a flat stretch; the charge has to swing or deepen shot to shot (scenario-craft §2)');
    });
    return out;
  }

  function replayReferences(win) {
    const shots = win.SCENES || [], findings = [];
    for (const shot of shots) {
      const design = shot?.shot?.videoDesign || {};
      const fields = new Set([design.before,design.action,design.after,shot?.visual?.action,shot?.timeline?.action]);
      for (const cue of fields) {
        if (typeof cue !== 'string') continue;
        const match = /\b(?:match|replay|repeat|recall|return to)\b[^.!?\n]{0,160}\bshot\s+(\d+)\b/i.exec(cue);
        if (!match) continue;
        const target = shots[Number(match[1])-1]?.id;
        if (target && cue.includes(target)) continue;
        findings.push({level:'warn',where:'shot ' + shot.id,what:
          'Check the replay against shot ' + match[1] + (target ? ' (currently ' + target + ')' : ' (missing)') +
          '. Name the verified source shot ID, subject, camera and prop state before the next edit.'});
      }
    }
    return findings;
  }

  // A dramatic turn can fall inside a shooting scene. Keep its production owner
  // and take numbers intact. Shot numbers here always refer to the original cards.
  function sequenceRanges(win) {
    const sequences = Array.isArray(win.STRUCTURE?.sequences) ? win.STRUCTURE.sequences.filter(Boolean) : [];
    const unified = win.STRUCTURE?.version==='structure-v2';
    const direction = unified && (typeof module==='object' && module.exports ? require('./shot-direction.js') : root.SHOT_DIRECTION);
    const cards = direction ? direction.playbackEntries(win.SCENES || []).filter(r=>!r.unscheduled && r.s.type!=='outro')
      .map(({s,i})=>({shot:s,no:i+1})) : (win.SCENES || []).flatMap((s, i) => PLACED(s) ? [{shot:s, no:i + 1}] : []);
    const findings = [];
    const starts = sequences.map(q => {
      if (q.fromShot == null) return cards.findIndex(c => PLACED(c.shot) && Array.isArray(q.scenes) && q.scenes.includes(c.shot.scene));
      const start = cards.findIndex(c => c.shot.id === q.fromShot);
      if (start < 0 || cards.some((c,i) => i > start && c.shot.id === q.fromShot))
        findings.push({level:'warn', where:'sequence ' + q.id, what:'fromShot must identify one existing story shot: ' + q.fromShot});
      return start;
    });
    const anchored = sequences.some(q => q.fromShot != null);
    if (anchored && starts.some((start,i) => i === 0 ? start !== 0 : start <= starts[i - 1] || start < 0))
      findings.push({level:'warn', where:'sequences', what:'Sequence starts must cover the first story shot and follow playback order.'});
    if (findings.length) return {ranges:[], findings};
    const ranges = sequences.flatMap((q,i) => {
      if (starts[i] < 0) return [];
      const following = starts.slice(i + 1).find(start => start >= 0) ?? cards.length;
      const members = cards.slice(starts[i], following);
      if (!members.length) return [];
      const first = members[0], last = members[members.length - 1];
      return [{id:q.id, title:q.title, purpose:q.purpose, question:q.question, payoff:q.payoff, first:first.no, last:last.no,
        firstShotId:first.shot.id || null, lastShotId:last.shot.id || null, shots:members.length,
        ...(unified && {numbers:members.map(c=>c.no)}), sceneNumbers:[...new Set(members.filter(c=>PLACED(c.shot)).map(c => c.shot.scene))]}];
    });
    return {ranges, findings};
  }

  /** Write the derived shot labels from the structure. Returns the number of shots touched. */
  function sync(win) {
    const st = win.STRUCTURE;
    if (!st || !Array.isArray(st.scenes)) return 0;
    const byNo = new Map(st.scenes.filter(sc => sc && posInt(sc.no)).map(sc => [sc.no, sc]));
    const multi = Array.isArray(st.sequences) && st.sequences.length > 1;
    const ranges = Array.isArray(st.sequences) && st.sequences.some(q => q?.fromShot != null) ? sequenceRanges(win).ranges : [];
    let n = 0;
    (win.SCENES || []).forEach((s, i) => {
      if (!PLACED(s) || s.scene === undefined) return;
      const sc = byNo.get(s.scene);
      if (!sc || !text(sc.place) || !text(sc.time)) return;
      s.sceneSlug = slugOf(sc);
      const owner = ranges.find(r => r.numbers?.includes(i+1) ?? (r.first <= i+1 && i+1 <= r.last)) || ownerOf(st, s.scene);
      if (multi && owner && text(owner.title)) s.sequence = owner.title;
      else delete s.sequence;
      n++;
    });
    return n;
  }

  function episodeTitle(win) {
    const plan = win.STORY && win.STORY.titlePlan;
    if (plan && Number.isSafeInteger(plan.episodeNumber) && plan.episodeNumber > 0 && typeof plan.headline === 'string' && plan.headline.trim()) {
      const prefix = plan.episodePrefix === 'EP-L' ? 'EP-L' : 'EP';
      return prefix + String(plan.episodeNumber).padStart(2, '0') + ' · ' + plan.headline.trim();
    }
  }

  /** The board as a tree — sequences → scenes → shots. `level` trims what each shot carries. */
  function outline(win, level) {
    const st = win.STRUCTURE || { sequences: [], scenes: [] };
    const shots = Array.isArray(win.SCENES) ? win.SCENES : [];
    const full = level === 'full';
    const shotRow = (s, i) => {
      const row = { no: i + 1, id: s.id || null, type: s.type, title: s.title, summary: s.summary, beat: s.beat, duration: s.duration, after: s.after };
      if (s.shot) Object.assign(row, {
        feel: s.shot.feel, info: s.shot.info, infoType: s.shot.infoType, ...framingOf(s), why: s.shot.why,
        soundPerspective: s.sound?.perspective || s.shot.depth?.sound,
        render: s.shot.render && s.shot.render.mode, share: s.shot.share,
        depth: s.shot.depth && s.shot.depth.mode,
      });
      const narration = Array.isArray(s.narration) ? s.narration : [];
      row.narration = narration.map(seg => seg && (seg.tts || seg.sub) || '').join(' ');
      row.speech = narration.map((seg, group) => ({ group: group + 1, id: seg && seg.id,
        speaker: seg && seg.speaker || null, delivery: seg && seg.delivery,
        text: seg && (seg.tts || seg.sub) || '' }));
      row.performance = (Array.isArray(s.performance) ? s.performance : []).map(event => {
        if (!event || event.kind === 'action') return event;
        const speech = row.speech[event.group - 1];
        return Object.assign({}, event, { text: speech ? speech.text : null,
          speaker: speech ? speech.speaker : null, lineId: speech && speech.id,
          unresolvedGroup: !speech });
      });
      const visual = s.visual || {};
      row.references = { characters: visual.character || [], location: s.shot && s.shot.location || visual.locationId,
        props: visual.props || [], propUsage: visual.propUsage || [] };
      row.media = visual;
      const scene = Array.isArray(st.scenes) && st.scenes.find(row => row?.no === s.scene);
      const owner = joinOwner(scene, shots[i - 1], s, win);
      // Inside one take the video model makes the cut; between the shots of a shot-video board the editor does.
      if (owner === 'editor') row.editCut = {...modelJoin(s), ...(s.boundaryBefore ? {boundaryBefore:s.boundaryBefore} : {})};
      else if (owner === 'model') row.modelTransition = modelJoin(s);
      else if (owner === 'card' && s.transition) row.transition = s.transition;
      if (s.timeline) row.timeline = s.timeline;
      if (full) row.raw = s;
      return row;
    };
    const placed = shots.map((s, i) => ({ s, i })).filter(x => PLACED(x.s));
    const sceneRows = (Array.isArray(st.scenes) ? st.scenes : []).filter(sc => sc && typeof sc === 'object').map(sc => Object.assign({}, sc, {
      slug: text(sc.place) && text(sc.time) ? slugOf(sc) : undefined,
      shots: level === 'scenes' ? placed.filter(x => x.s.scene === sc.no).map(x => x.i + 1)
                                : placed.filter(x => x.s.scene === sc.no).map(x => shotRow(x.s, x.i)),
    }));
    const byNo = new Map(sceneRows.map(r => [r.no, r]));
    const grouped = sequenceRanges(win);
    const anchored = Array.isArray(st.sequences) && st.sequences.some(q => q?.fromShot != null) && !grouped.findings.length;
    const sequences = (Array.isArray(st.sequences) ? st.sequences : []).filter(q => q && typeof q === 'object').map(q => {
      const owned = Array.isArray(q.scenes) ? q.scenes : [];
      const range = anchored && grouped.ranges.find(r => r.id === q.id);
      const numbers = range ? range.sceneNumbers : owned;
      return {...q, ...(range ? {productionScenes:owned, firstShotId:range.firstShotId, lastShotId:range.lastShotId} : {}),
        scenes:level === 'outline' ? numbers : numbers.map(no => {
          const scene = byNo.get(no);
          if (!scene) return {no,missing:true};
          return range ? {...scene,shots:scene.shots.filter(row => {
            const at = typeof row === 'number' ? row : row.no;
            return range.numbers?.includes(at) ?? (at >= range.first && at <= range.last);
          })} : scene;
        })};
    });
    const orphans = placed.filter(x => x.s.scene === undefined || !byNo.has(x.s.scene)).map(x => shotRow(x.s, x.i));
    const spliced = shots.map((s, i) => ({ s, i })).filter(x => !PLACED(x.s)).map(x => shotRow(x.s, x.i));
    const playbackIndices = [];
    shots.forEach((s, i) => {
      if (!PLACED(s)) return;
      playbackIndices.push(i);
      shots.forEach((b, j) => { if (b.type === 'broll' && b.after === i) playbackIndices.push(j); });
    });
    shots.forEach((s, i) => { if (s.type === 'outro') playbackIndices.push(i); });
    const scheduled = new Set(playbackIndices);
    return { version: st.version, format: win.FORMAT || 'shorts-9x16', shots: shots.length,
             ...(episodeTitle(win) ? { title: episodeTitle(win), titlePlan: win.STORY.titlePlan } : {}),
             sequences, sequenceGroups:grouped, unplacedShots: orphans, splicedShots: spliced,
             playback: playbackIndices.map(i => shotRow(shots[i], i)),
             unscheduledShots: shots.flatMap((s, i) => scheduled.has(i) ? [] : [shotRow(s, i)]) };

  }

  // Sentence spans of spoken words, with offsets into the given text.
  function spokenSentences(words, language) {
    // Protect initials, honorifics and ellipses before ICU looks for sentence endings.
    const normalized = words.replace(/\b(?:Dr|Mr|Ms|Mrs|Prof|Sr|Jr|St)\.|(?:\b[A-Za-z]\.){2,}|\.{3,}/gi,
      term => term.replaceAll('.', '·'));
    let segmenter;
    try { segmenter = new Intl.Segmenter(language || undefined, {granularity:'sentence'}); }
    catch { segmenter = new Intl.Segmenter(undefined, {granularity:'sentence'}); }
    const segmented = normalized.replace(/\.([”’"']?\s+)(?=\p{Ll})/gu,'!$1');
    return [...segmenter.segment(segmented)].filter(({segment}) => /[\p{L}\p{N}]/u.test(segment)).map(row => {
      const start = row.index + row.segment.length - row.segment.trimStart().length;
      return {start, end:row.index + row.segment.trimEnd().length, text:words.slice(row.index,row.index + row.segment.length).trim()};
    });
  }

  // Keep the source turn intact even when it covers several sentences or pictures.
  // A narration ID belongs to the recording. Only sentenceId joins adjacent fragments.
  function sameSourceTurns(spans, lines) {
    const groups = rows => {
      const result = [];
      for (const row of rows) {
        if (row.sentenceId && row.sentenceId === result.at(-1)?.[0].sentenceId) result.at(-1).push(row);
        else result.push([row]);
      }
      return result;
    };
    const source = groups(spans);
    const spoken = groups(lines);
    return source.length === spoken.length && source.every((parts,i) => {
      const first = parts[0], utterance = spoken[i];
      const original = first.source?.slice(first.start,parts.at(-1).end) ?? parts.map(p=>p.text).join(' ');
      // Only the source can supply a separator. Consecutive fragments can
      // meet at a punctuation mark or have no whitespace between them.
      let remaining = original.trim();
      for (const line of utterance) {
        const fragment = line.tts.trim();
        if (line.sentenceId && line.sentenceId !== first.sentenceId ||
            line.speaker !== (first.speaker ?? utterance[0].speaker) || !remaining.startsWith(fragment)) return false;
        remaining = remaining.slice(fragment.length).trimStart();
      }
      return !remaining;
    });
  }

  function shotBoundaryFinding(win, shot, index, drafting = false, historicalFlow = false) {
    const continuous = shotVideo()?.moments?.composed(win);
    if ((!continuous && win.STORY?.shotBoundaryVersion !== 1) || shot.shot?.render?.mode && shot.shot.render.mode !== 'generated_video') return;
    const where = shot.id || 'shot ' + (index + 1);
    const issue = (code, detail) => ({level:'bad', code, where, what:code + ': ' + where + ' ' + detail});
    const guides = shot.visual?.guideFrames || [];
    const director = typeof module === 'object' && module.exports ? require('./scene-direction.js') : root.SCENE_DIRECTION;
    const directions = [shot.shot?.videoDesign?.action, shot.visual?.video?.promptSource?.action,
      shot.visual?.action, shot.timeline?.action, shot.timeline?.framing,
      ...(continuous ? [shot.shot?.videoDesign?.before,shot.shot?.videoDesign?.after,
        shot.visual?.video?.prompt,shot.visual?.video?.promptSource?.before,shot.visual?.video?.promptSource?.after,
        ...(shot.moments || []).map(m => m?.visible),
        ...(shot.performance || []).filter(e => e.kind === 'action').flatMap(e => [e.text,e.videoDirection]),
        shot.shot?.cameraWork?.path,shot.shot?.cameraWork?.cue,shot.shot?.cameraWork?.target,
        shot.shot?.cameraWork?.end,historicalFlow ? shot.videoDirection?.prompt : director.savedFraming(shot)] : [])].filter(text);
    // A cut, or a later sentence that names another shot size without camera travel, is a second setup.
    // A continuous move that lands on another size stays on its card.
    const script = continuous ? director.orderedSpeech(shot).map(line => line?.tts) : [];
    const changesSetup = direction => {
      const prose = continuous ? shotVideo().moments.directionProse(direction,script) : direction.replace(/"[^"\n]*"|“[^”\n]*”|「[^」\n]*」|『[^』\n]*』/gu,'');
      if (continuous) return director.cutsWithinMove(prose,true);
      if (/(?:^\s*|\bthen\s+|[,.;]\s*)(?:(?:(?:hard|jump|match) )?cut(?:s)? (?:back )?to|reverse to)\b|\b(?:the camera|we) cuts? (?:back )?to\b/i.test(prose)) return true;
      const size = /(?:\bthen\s+|[.;]\s+)(?:an? |the )?(?:extreme |tight(?:er)? |wide(?:r)? )?(?:close[- ]?up|(?:wide|long|medium|two)[- ]shot)\b/gi;
      const travel = /\b(?:camera|pull(?:s|ing)? (?:back|out)|push(?:es|ing)? in|doll(?:y|ies|ying)|zoom(?:s|ing)?|track(?:s|ing)?|pan(?:s|ning)?|tilt(?:s|ing)?|crane(?:s|d)?|orbit(?:s|ing)?|glid(?:e|es|ing)|drift(?:s|ing)?|eas(?:e|es|ing))\b/i;
      return [...prose.matchAll(size)].some(found => !travel.test(prose.slice(found.index).replace(/^[.;]\s*/,'').split(/[.;]/)[0]));
    };
    const cutWords = directions.find(changesSetup);
    if (cutWords || guides.slice(1).some(frame => frame.triggers?.includes('angle') && !(continuous && frame.cameraAnchor)))
      return issue('shot_setup_change', 'needs a separate card and opening when the camera composition or shot size changes. Keep a continuous camera move on this card.' +
        (cutWords ? ' This direction reads as a cut: "' + (cutWords.split(/(?<=[.!?;])\s+|\n+/).find((part, i) => changesSetup((i ? '. ' : '') + part)) ?? cutWords) + '"' : ''));
    const lines = (continuous ? director.orderedSpeech(shot) : shot.narration || []).filter(line => text(line?.tts));
    if (!lines.length && (!continuous || drafting)) return;
    const scene = win.STRUCTURE?.scenes?.find(row => row.no === shot.scene);
    if (continuous) {
      const spans = shotVideo().moments.keys(shot).map(key => shotVideo().moments.beatFor(scene,key)?.sourceSpeech).filter(Boolean);
      if (spans.length && !sameSourceTurns(spans,lines))
        return issue('shot_source_speech_changed', 'preserve the words, speakers and order of the source turns on this camera run.');
      return;
    }
    const span = boundPictureBeat(shot, scene)?.sourceSpeech;
    if (span && lines.map(line => line.tts).join(' ').trim() !== span.text.trim())
      return issue('shot_source_speech_changed', 'does not match the exact spoken words of ' + span.sentenceId);
    const words = lines.map(line => line.tts).join(' ').replace(/\[[^\]]*\]/g, '').trim();
    const segments = spokenSentences(words, win.STORY.language);
    if (segments.length > 1 || lines.length > 1 && !lines.every(line => line.sentenceId && line.sentenceId === lines[0].sentenceId))
      return {...issue('shot_multiple_sentences', 'needs one spoken sentence per shot. Preserve the words and order when splitting the cards.'),
        suggestedSentences:segments.length > 1 ? segments.map(row => row.text) : lines.map(line => line.tts)};
  }

  // A sentence stays whole on its shot. Length never splits one (owner directive, 2026-12-09).
  function shotSentenceFinding(win, shot, index) {
    if (win.STORY?.shotBoundaryVersion !== 1 || shotVideo()?.moments?.composed(win)) return;
    const scene = win.STRUCTURE?.scenes?.find(row => row.no === shot.scene);
    const span = boundPictureBeat(shot, scene)?.sourceSpeech;
    if (!span || !text(span.source) || !text(span.text)) return;
    const start = span.start + span.text.length - span.text.trimStart().length;
    const end = span.start + span.text.trimEnd().length;
    const whole = spokenSentences(span.source, win.STORY.language);
    if (whole.some(row => row.start === start) && whole.some(row => row.end === end)) return;
    const where = shot.id || 'shot ' + (index + 1);
    return {level:'warn', code:'shot_sentence_split', where, what:'shot_sentence_split: ' + where + ' holds part of a spoken sentence of ' + span.sentenceId +
      '. Keep each sentence whole on one shot. Add a shot where the speaker, sentence, camera composition or shot size changes.'};
  }

  // Check a source card before scene planning flattens its lines across cuts.
  function shotSpeakerFinding(win, shot, index) {
    const speakers = new Set();
    const events = Array.isArray(shot.performance) ? shot.performance : [];
    const narration = Array.isArray(shot.narration) ? shot.narration : [];
    const clip = shot.visual?.reuse?.clip || shot.visual?.clip;
    const transcripts = Array.isArray(win.STORY?.transcripts) ? win.STORY.transcripts : [];
    const groups = clip && transcripts.find(item => item?.shot === index + 1 && item.source === clip)?.groups;
    const narrator = win.SB_DOC?.narratorCharacterId;
    // A screenplay pasted into one tts field still assigns the labelled turns.
    // Only parse explicit labels, so a mention of the listener in ordinary speech stays valid.
    const labelledTexts = narration.flatMap(line => {
      if (typeof line?.tts !== 'string') return [];
      const words = line.tts.replace(/\*\*/gu, '').replace(/\[([^\[\]\r\n:：]+)\][ \t]*[:：]?/gu, ' $1: ');
      return /[:：]/u.test(words) ? [words] : [];
    });
    let hasSpeakerLabel = false;
    if (labelledTexts.length) {
      const registry = win.SB_DOC?.characters;
      const cast = Array.isArray(registry) ? registry : Object.entries(registry || {}).map(([id, entry]) => ({...entry,id}));
      const names = new Map();
      for (const id of [...(castOf(shot) || []), ...narration.map(line => line?.speaker),
        ...(win.STRUCTURE?.scenes?.find(scene => scene?.no === shot.scene)?.speakers || [])]) {
        if (text(id)) names.set(id.toLowerCase(), id);
      }
      for (const actor of cast) {
        if (!text(actor?.id)) continue;
        names.set(actor.id.toLowerCase(), actor.id);
        if (text(actor.name)) names.set(actor.name.toLowerCase(), actor.id);
      }
      for (const words of labelledTexts) {
        const labels = [...words.matchAll(/(?:^|\n|[.!?。！？]\s+)\s*([\p{L}\p{N}_-]+(?: [\p{L}\p{N}_-]+){0,4})\s*[:：]/gu)];
        for (const [, label] of labels) {
          const id = names.get(label.toLowerCase());
          if (id) { speakers.add(id); hasSpeakerLabel = true; }
        }
        // Screenplay shorthand may put the reply directly after the previous
        // words without punctuation. Only scan those suffixes in a labelled turn.
        if (labels.some(match => names.has(match[1].toLowerCase()))) {
          for (const prefix of words.toLowerCase().split(/[:：]/u).slice(0, -1)) {
            const tail = prefix.trimEnd();
            for (const [name, id] of names) {
              if (tail === name || tail.endsWith(' ' + name) || tail.endsWith('\n' + name)) speakers.add(id);
            }
          }
        }
      }
    }
    for (const event of events) {
      if (['dialogue', 'narration'].includes(event?.kind) && text(event.character)) speakers.add(event.character);
    }
    for (const lines of [narration, Array.isArray(groups) ? groups : []]) {
      lines.forEach((line, i) => {
        if (!line || !(text(line.tts) || text(line.text) || text(line.sub))) return;
        const performer = events.find(event => event?.group === i + 1 && ['dialogue', 'narration'].includes(event.kind))?.character;
        speakers.add(line.speaker || performer || narrator || null);
      });
    }
    if (speakers.size <= 1) return;
    // A continuous dialogue still needs a real, attributed line for each voice.
    if (shotVideo()?.moments?.composed(win) && !hasSpeakerLabel && !groups?.length &&
        [...speakers].every(id => text(id) && narration.some(line => line.speaker === id && text(line.tts)))) return;
    const where = shot.id || 'shot ' + (index + 1);
    const names = [...speakers].map(id => id || '(unassigned narrator)').join(', ');
    return {level:'bad', code:'shot_multiple_speakers', where,
      what:'shot_multiple_speakers: ' + where + ' has ' + names + (shotVideo()?.moments?.composed(win)
        ? '. Give each turn its own line with an explicit speaker in playback order.'
        : '. Give each speaker turn its own shot in playback order. A one-take can have only one voice.')};
  }

  /** Location sheet IDs, set manifests and camera views describe the same physical set at different levels. */
  function sceneGeography(win, no, proposed) {
    const scenes = win.STRUCTURE?.scenes;
    const scene = Array.isArray(scenes) && scenes.find(row => row?.no === no);
    const findings = [];
    if (!scene) return { findings };
    const normalize = value => text(value) ? value.trim().normalize().toLowerCase() : '';
    const sheets = Array.isArray(win.SB_DOC?.locations) ? win.SB_DOC.locations.filter(Boolean) : [];
    const named = value => sheets.find(sheet => [sheet.id, sheet.name].some(key => text(key) && normalize(key) === value));
    const place = normalize(scene.place);
    const sheet = named(place);
    const anchor = scene.locationId || sheet?.id;
    const versioned = win.STORY?.scenePlaceVersion === 1;
    const bad = (where, detail) => findings.push({level:'bad', code:'scene_location_conflict', where,
      what:'scene_location_conflict: scene ' + no + ' (' + (scene.place || 'unnamed') + '): ' + detail + '. Give a different filming location its own scene.'});
    const sceneLabel = 'scene ' + no;
    if (versioned && !place) bad(sceneLabel, 'the scene needs a single filming place');
    // An explicit transition changes the set even when someone gives the combined text a sheet.
    const transfer = /(?:[→⇒➜]|->|\s(?:then|cut to|intercut with)[:\s]|^from\s+.+\s+to\s+.+|에서\s*.+(?:으로|로)(?:\s*(?:이동|전환))?$)/;
    const places = place.split(/\s*[/／]\s*|\s+(?:and|to)\s+|\s*&\s*|(?<=[가-힣])(?:와|과)\s+/);
    const setName = value => named(value) || /(?:\b(?:caf[eé]|station|platform|room|studio|house|office|street|kitchen|park|school|hall|shop|airport|lobby)|카페|승강장|정류장|식당|역|방|주방|공원|거리|학교|사무실)$/.test(value);
    if (transfer.test(place) || !sheet && (/\s[/／]\s/.test(place) ||
        places.length > 1 && places.every(setName)))
      bad(sceneLabel, 'the slugline lists multiple places');
    if (scene.locationId && sheet && scene.locationId !== sheet.id)
      bad(sceneLabel, 'the slugline identifies ' + sheet.id + ' but the scene selects ' + scene.locationId);
    let locationId = anchor, setId, lastZone;
    for (const card of Array.isArray(win.SCENES) ? win.SCENES : []) {
      if (!card || card.scene !== no) continue;
      const where = card.id || sceneLabel;
      const declared = normalize(card.place);
      // Screenplay location headings explicitly name what the camera shows. Quoted lines can mention other places.
      for (const field of [card.summary, card.timeline?.framing, card.timeline?.action]) {
        if (!text(field)) continue;
        const directions = field.replace(/"[^"]*"|“[^”]*”/g, '');
        for (const match of directions.matchAll(/(?:^|[.!?]\s+|\n)(?:cut to:\s*)?(?:int\.|ext\.)\s+([^.,!?:;\n—–]+?)(?=\s+-\s|[.,!?:;\n—–]|$)/gi)) {
          const heading = normalize(match[1]);
          if (place && heading !== place && !(anchor && named(heading)?.id === anchor))
            bad(where, 'the shot heading names ' + match[1]);
        }
      }
      const binding = card.shot?.location;
      if(binding?.zoneId){
        if(lastZone && lastZone!==binding.zoneId)bad(where,'use a connected route or a new scene to leave '+lastZone);
        lastZone=binding.route?.at(-1)||binding.zoneId;
      }
      const sheetForSet = binding?.manifest && sheets.find(entry => entry.manifest === binding.manifest);
      const ids = [card.locationId, card.visual?.locationId, sheetForSet?.id || (versioned || scene.locationId ? binding?.id : undefined), proposed && proposed.id === card.id && proposed.location].filter(text);
      if (versioned && (PLACED(card) || card.shot?.render?.mode === 'generated_video' || card.shot?.render?.mode === 'still_camera') && !declared && !ids.some(id => id === anchor || normalize(id) === place))
        findings.push({level:'bad', code:'shot_place_required', where, what:'shot_place_required: give ' + where + ' the filmed place or the scene locationId.'});
      if (declared && place && declared !== place && !(anchor && named(declared)?.id === anchor))
        bad(where, where + ' declares ' + card.place);
      for (const id of ids) {
        if (locationId && id !== locationId) bad(where, where + ' uses ' + id + ', expected ' + locationId);
        else locationId = id;
        if (versioned && !anchor && normalize(id) !== place)
          bad(where, 'set locationId on the scene to bind ' + id + ' to its slugline');
      }
      if (text(binding?.id)) {
        if (setId && binding.id !== setId) bad(where, where + ' binds set ' + binding.id + ', expected ' + setId);
        else setId = binding.id;
      }
    }
    return {locationId, findings};
  }

  function executionCheck(win, draftingCamera = false, sceneTimings, joinContext) {
    const out = [], bad = (where, what) => out.push({level: 'bad', where, what});
    if (!win || !Array.isArray(win.SCENES)) return [{level:'bad',where:'board',what:'SCENES must be an array'}];
    const shots = win.SCENES, ids = new Map();
    if (shotVideo()?.moments?.composed(win)) for (const scene of win.STRUCTURE?.scenes ?? [])
      out.push(...shotVideo().moments.sceneIssues(scene, shots.filter(s => s?.scene === scene.no && !(draftingCamera && s.shot?.intentKey && !s.shot.directedFor && !s.moments && !s.boundaryBefore)), win.STORY.language,false,sceneTimings,joinContext));
    if (!shots.length) bad('board', 'the board has no shots');
    shots.forEach((s, i) => {
      if (s?.transitionCue) {
        const scene = Array.isArray(win.STRUCTURE?.scenes) && win.STRUCTURE.scenes.find(row => row?.no === s.scene);
        if (s.timeline) bad('shot ' + (i + 1), 'Use timeline.transitionCue on a timed shot');
        if (joinOwner(scene, shots[i - 1], s) !== 'model')
          bad('shot ' + (i + 1), 'transitionCue needs a preceding shot in the same generated take');
      }
      const where = 'shot ' + (i + 1);
      if (!s || typeof s !== 'object' || Array.isArray(s)) { bad(where, 'shot must be an object'); return; }
      const speakerIssue = shotSpeakerFinding(win, s, i);
      if (speakerIssue) out.push(speakerIssue);
      const boundaryIssue = shotBoundaryFinding(win, s, i, draftingCamera);
      if (boundaryIssue) out.push(boundaryIssue);
      const sentenceIssue = shotSentenceFinding(win, s, i);
      if (sentenceIssue) out.push(sentenceIssue);
      if (s.id !== undefined) {
        if (typeof s.id !== 'string' || !/^s\d{4,}$/.test(s.id)) bad(where, 'id: expected s followed by at least four digits (for example s0001)');
        else if (ids.has(s.id)) bad(where, `id: duplicate ${s.id} (already used by shot ${ids.get(s.id)})`);
        else ids.set(s.id, i + 1);
      }
      if (TYPES.indexOf(s.type) < 0) bad(where, 'unsupported shot type ' + JSON.stringify(s.type));
      if (s.shot?.render?.mode !== undefined && !RENDER_MODES.includes(s.shot.render.mode)) bad(where, 'unsupported render mode ' + JSON.stringify(s.shot.render.mode));
      // No renderer draws marks over a clip (owner decision 2026-10-18): the retired footage route cannot execute.
      if (s.visual?.slide?.treatment === 'footage') bad(where, 'treatment:"footage" is retired — nothing is drawn over video; use an editorial motion diagram or a clean clip');
      const matchShot = s.shot?.eyeline?.matchShot;
      if (matchShot !== undefined && (!posInt(matchShot) || !shots[matchShot - 1] || matchShot === i + 1)) bad(where, 'eyeline.matchShot must reference another existing shot, not ' + matchShot);
      if (s.duration !== undefined && (!Number.isFinite(s.duration) || s.duration <= 0)) bad(where, 'duration must be finite and positive');
      if (s.narration !== undefined && !Array.isArray(s.narration)) bad(where, 'narration must be an array');
      if (Array.isArray(s.narration)) s.narration.forEach((n, j) => {
        if (!n || typeof n !== 'object' || typeof n.tts !== 'string') bad(where, 'narration group ' + (j + 1) + ' requires text');
      });
      if (s.performance !== undefined && !Array.isArray(s.performance)) bad(where, 'performance must be an array');
      if (Array.isArray(s.performance)) s.performance.forEach((e, j) => {
        if (!e || !['action','dialogue','narration'].includes(e.kind)) { bad(where, 'invalid performance event ' + (j + 1)); return; }
        if (e.kind === 'action') {
          if (typeof e.text !== 'string') bad(where, 'action requires text');
        } else {
          const transcript = win.STORY?.transcripts?.find(item => item.shot === i + 1 && item.source === (s.visual?.reuse?.clip || s.visual?.clip));
          const groups = (s.narration || []).length ? s.narration : transcript?.groups;
          if (!Number.isInteger(e.group) || e.group < 1 || !Array.isArray(groups) || !groups[e.group - 1])
            bad(where, 'performance speech references a missing narration group (event ' + (j + 1) + ', group ' + e.group + ')');
        }
      });
      if (s.type === 'broll' && (!Number.isInteger(s.after) || s.after < 0 || !shots[s.after] || ['broll','outro'].includes(shots[s.after].type)))
        bad(where, 'broll.after must reference a main shot by zero-based index, not ' + s.after);
    });
    const st = win.STRUCTURE;
    if (st === undefined) return out;
    if (!st || typeof st !== 'object' || !Array.isArray(st.scenes) || !Array.isArray(st.sequences)) {
      bad('structure', 'STRUCTURE.scenes and STRUCTURE.sequences must be arrays'); return out;
    }
    const sceneNos = new Set(), sequences = new Set();
    const lastScene = st.sequences.flatMap(q => Array.isArray(q?.scenes) ? q.scenes : []).at(-1);
    st.scenes.forEach(sc => {
      if (!sc || !posInt(sc.no)) bad('structure', 'scene.no must be a positive integer');
      else if (sceneNos.has(sc.no)) bad('structure', 'duplicate scene.no ' + sc.no);
      else sceneNos.add(sc.no);
      if (sc?.render !== undefined && !RENDER_MODES.includes(sc.render?.mode)) bad('scene ' + sc.no, 'unsupported render mode ' + JSON.stringify(sc.render?.mode));
      if (sc?.exitTransition !== undefined) {
        const effect = sc.exitTransition?.transition;
        if (effect === 'end' && sc.no !== lastScene) bad('scene ' + sc.no, 'end is only valid after the final scene. Choose the edit into the next scene.');
        else if (effect !== 'end' && !TRANSITION_RE.test(effect)) bad('scene ' + sc.no, 'Unknown exitTransition ' + JSON.stringify(effect));
      }
    });
    for (const sc of st.scenes.filter(s => s && (s.directionDefaults?.cameraMoves || win.STORY?.sceneCameraVersion >= 1 ||
        shots.some(card => card?.scene === s.no && (card.shot?.cameraWork || card.visual?.guideFrames?.some(frame => frame.cameraAnchor)))))) {
      const resolver = typeof module === 'object' && module.exports ? require('./scene-direction.js') : root.SCENE_DIRECTION;
      for (const problem of resolver.cameraPlanProblems(sc, shots.filter(s => s?.scene === sc.no), !draftingCamera, win.STORY?.sceneCameraVersion >= 1))
        out.push({level:draftingCamera && (problem.startsWith('scene_camera_anchors:') || problem.startsWith('scene_camera_plan_missing:')) ? 'warn' : 'bad', where:'scene ' + sc.no, what:problem});
    }
    // A shot-video board asks every generated shot for its camera work. A write reports the ones still open;
    // shot_icons, shot_image, video_plan and the storyboard stage refuse them.
    const undirected = shotVideo().missingCameraWork(win);
    if (undirected.length) out.push({level:'warn', code:'shot_camera_required', where:'board',
      what:'shot_camera_required: ' + undirected.length + ' generated shot' + (undirected.length > 1 ? 's state' : ' states') + ' no camera work yet (' + undirected.join(', ') +
        '). Set each with shot_icons move; a held frame is camera.static with its reason. A scene\'s shot images and each shot\'s video wait for it.'});
    for (const no of sceneNos) out.push(...sceneGeography(win, no).findings);
    st.sequences.forEach(q => {
      if (!q || !text(q.id) || !Array.isArray(q.scenes)) { bad('structure', 'sequence requires id and scene references'); return; }
      if (sequences.has(q.id)) bad('structure', 'duplicate sequence.id ' + q.id);
      sequences.add(q.id);
      q.scenes.forEach(no => { if (!sceneNos.has(no)) bad('structure', 'sequence references unknown scene ' + no); });
    });
    shots.forEach((s,i) => { if (s && s.scene !== undefined && !sceneNos.has(s.scene)) bad('shot ' + (i+1), 'scene reference does not exist: ' + s.scene); });
    // A board started with story_sequence is written sequence → scene → shot story, then each
    // shot's characters, then its lines and icon attributes (user directive 2026-10-31). Older
    // boards keep their contract; production_workflow checks the story when text_storyboard completes.
    if (win.STORY?.authoring === 'story-first') {
      const owned = new Set(st.sequences.flatMap(q => q && Array.isArray(q.scenes) ? q.scenes : []));
      st.scenes.forEach(sc => {
        if (!sc || !posInt(sc.no)) return;
        if (!owned.has(sc.no)) bad('scene ' + sc.no, 'story_order: belongs to no sequence — write it with story_scene');
        if (!text(sc.summary)) bad('scene ' + sc.no, 'story_order: no summary — write the scene story with story_scene');
      });
      shots.forEach((s,i) => {
        if (!s || ['broll','outro'].includes(s.type)) return;
        const where = 'shot ' + (i+1), cast = castOf(s), lines = Array.isArray(s.narration) ? s.narration : [];
        if (s.scene === undefined) bad(where, 'story_order: no scene — write the shot story with story_shot');
        if (!text(s.summary)) bad(where, 'story_order: no summary — write the shot story with story_shot');
        if (!cast && (lines.length || hasIcons(s, st.scenes.find(sc => sc?.no === s.scene), win.STORY.shotVideoVersion === 2)))
          bad(where, 'story_order: ' + (lines.length ? 'lines' : 'icon attributes') + ' before characters — set the shot\'s characters with shot_characters');
        if (cast) lines.forEach(l => {
          if (l && l.delivery === 'on_screen' && l.speaker && cast.indexOf(l.speaker) === -1)
            bad(where, 'story_order: ' + l.speaker + ' speaks on screen but is not among the shot\'s characters');
        });
      });
    }
    return out;
  }
  /** An inherited scene route is already available before the cast and shot direction. */
  function hasIcons(s, scene, continuous) {
    const p = s.shot || {};
    const localRender = scene?.render ? Object.keys(p.render || {}).some(key => !['mode','purpose','reason'].includes(key)) : p.render;
    // A continuous draft can commit its opening crop alongside the viewer cue before casting.
    const plannedSize = continuous && s.moments?.length && text(p.feel) && text(p.info);
    return !!(localRender || (p.size && !plannedSize) || p.angle || p.depth || (Array.isArray(p.techniques) && p.techniques.length) || (s.visual && s.visual.frames));
  }
  /** A shot's characters — visual.character, or a legacy visual.characters list; undefined until set. */
  function castOf(s) {
    const v = s && s.visual || {};
    const list = 'character' in v ? (v.character == null ? [] : [].concat(v.character)) : Array.isArray(v.characters) ? v.characters : undefined;
    return list && list.map(e => typeof e === 'string' ? e : e && e.id).filter(text);
  }
  /** What the story outline still lacks: a sequence without scenes, a scene without a sequence, summary or shot, a shot without its story. */
  function outlineGaps(win) {
    const st = win && win.STRUCTURE;
    if (!st || !Array.isArray(st.sequences) || !st.sequences.length) return ['no sequence'];
    const shots = (Array.isArray(win.SCENES) ? win.SCENES : []).filter(s => s && !['broll','outro'].includes(s.type));
    const owned = new Set(st.sequences.flatMap(q => q && Array.isArray(q.scenes) ? q.scenes : []));
    const gaps = st.sequences.filter(q => !q || !Array.isArray(q.scenes) || (!q.scenes.length && !text(q.fromShot))).map(q => 'sequence ' + (q && q.id) + ' has no scene');
    if (st.sequences.some(q => q?.fromShot != null)) gaps.push(...sequenceRanges(win).findings.map(f => f.where + ': ' + f.what));
    (Array.isArray(st.scenes) ? st.scenes : []).forEach(sc => {
      if (!sc) return;
      if (!owned.has(sc.no)) gaps.push('scene ' + sc.no + ' belongs to no sequence');
      if (!text(sc.summary)) gaps.push('scene ' + sc.no + ' has no summary');
      if (!shots.some(s => s.scene === sc.no)) gaps.push('scene ' + sc.no + ' has no shot');
    });
    shots.forEach(s => { if (s.scene === undefined || !text(s.summary)) gaps.push('shot ' + (s.id || '?') + ' has no story'); });
    return gaps;
  }
  function castGaps(win) {
    return (Array.isArray(win && win.SCENES) ? win.SCENES : [])
      .filter(s => s && !['broll','outro'].includes(s.type) && !castOf(s)).map(s => 'shot ' + (s.id || '?') + ' has no characters');
  }
  // A picture route draws its shot from a generated start image (and an end image when first_last).
  const renderMode = (win, card) => win.STRUCTURE?.scenes?.find(scene => scene.no === card.scene)?.render?.mode ?? card.shot?.render?.mode;
  const imageRoute = (win, card) => ['still_camera', 'generated_video'].includes(renderMode(win, card));
  function frameOwner(win, shot) {
    const owner = win.STRUCTURE?.scenes?.find(scene => scene.no === shot.scene);
    if ((owner?.render?.mode ?? shot.shot?.render?.mode) !== 'generated_video') return undefined;
    if (owner?.render?.mode === 'generated_video') return owner;
    // On a shot-video board the picture of every generated shot is its own start image (referenceImage).
    if (owner && (owner.frames !== undefined || owner.speakers !== undefined || shotVideo().isShotVideo(win))) return owner;
    if (owner?.videoDirection?.referenceContinuity && text(shot.referenceImage)) {
      const production = typeof module === 'object' && module.exports ? require('./production-mode.js') : root.PRODUCTION_MODE;
      if (production?.usesH3ShotPictures(win, shot)) return owner;
    }
  }
  function framePlan(shot) {
    const routing = typeof module === 'object' && module.exports ? require('./render-routing.js') : root.RENDER_ROUTING;
    return routing.framePlan(shot);
  }
  function shotImage(win, shot) {
    const owner = frameOwner(win, shot);
    if (owner) {
      // A generated shot of a shot-video board has one start image, which shot-video.js startImage reads.
      if (shotVideo().isShotVideo(win)) return shotVideo().startImage(shot);
      if (text(shot.referenceImage)) return shot.referenceImage;
      const opening = shot.timeline?.images?.find(pin => pin.role === 'start' && pin.frame === shot.timeline.startFrame);
      if (text(opening?.path)) return opening.path;
      const first = win.SCENES.find(card => card?.scene === owner.no);
      const guide = shot.visual?.guideFrames?.find(row => row.cameraAnchor === 'start' || row.triggers?.includes('opening'));
      const part = owner.parts?.find(part => part.from === shot.id);
      const stored = shot.shot?.render?.mode === 'generated_video' && (owner.frames !== undefined || owner.speakers !== undefined)
        ? shot.visual?.frames?.start : framePlan(shot).start;
      return (first === shot ? owner.frames?.start : part?.frames?.start) || guide?.path || stored;
    }
    return shot.timeline?.images?.find(pin => pin.role === 'start')?.path || framePlan(shot).start;
  }
  const shotVideo = () => typeof module === 'object' && module.exports ? require('./shot-video.js') : root.SHOT_VIDEO;
  /** Shots still waiting for icon attributes: a render route, and for a picture route its size, angle and frame plan. */
  function iconGaps(win) {
    return (Array.isArray(win && win.SCENES) ? win.SCENES : []).filter(s => s && !['broll','outro'].includes(s.type)).flatMap(s => {
      const p = s.shot || {}, frames = s.visual && s.visual.frames;
      if (!renderMode(win,s)) return ['shot ' + (s.id || '?') + ' has no render route'];
      return imageRoute(win,s) && !(p.size && p.angle && (frameOwner(win, s) || frames && frames.mode)) ? ['shot ' + (s.id || '?') + ' has no size, angle or frame plan'] : [];
    });
  }
  /** Picture-route cards without their own image or any required legacy endpoint. */
  function imageGaps(win, sceneNo, available = () => true) {
    return (Array.isArray(win && win.SCENES) ? win.SCENES : []).filter(s =>
      PLACED(s) && imageRoute(win,s) && (sceneNo === undefined || s.scene === sceneNo)).flatMap(s => {
      const id = 'shot ' + (s.id || '?');
      const image = shotImage(win, s);
      const owner = frameOwner(win, s);
      const label = owner ? 'shot image' : 'start image';
      if (!text(image)) return [id + ' has no ' + label];
      if (!available(image)) return [id + ' has an unreadable ' + label + ' (' + image + ')'];
      if (owner) return [];
      const frames = framePlan(s);
      if (frames.mode !== 'first_last') return [];
      if (!text(frames.end)) return [id + ' has no end image'];
      return available(frames.end) ? [] : [id + ' has an unreadable end image (' + frames.end + ')'];
    });
  }
  /** The inputs identified by an archived visual.video.promptBasis: the frame plan,
      the cast, the on-screen lines (MSR adds its own), the camera move, the focus technique and, on
      MSR, the size, angle and depth. isFocus(id) names the focus techniques (film-techniques.js). */
  function promptBasis(s, isFocus) {
    const p = s && s.shot || {}, v = s && s.visual || {}, cam = v.camera || {};
    const mode = v.frames && v.frames.mode || 'first', msr = mode === 'reference';
    return {
      frames: mode,
      cast: castOf(s) || [],
      lines: msr ? [] : (Array.isArray(s.narration) ? s.narration : []).filter(l => l && l.delivery === 'on_screen' && l.tts).map(l => l.speaker + ': ' + l.tts),
      // shot_prompt also writes the closing composition and the rack focus subjects; each joins only when set,
      // so a basis recorded before they existed still matches.
      camera: [cam.movement, cam.speed, cam.target].concat(cam.end ? [cam.end] : []).concat(cam.view ? [JSON.stringify(cam.view)] : []).map(x => x == null ? '' : String(x)).join(' | '),
      focus: (Array.isArray(p.techniques) ? p.techniques : []).filter(t => t && t.id && isFocus(t.id)).map(t => t.from && t.to ? t.id + ': ' + t.from + ' → ' + t.to : t.on ? t.id + ' @ ' + t.on : t.id),
      framing: msr ? [p.size || '', p.angle || '', p.depth ? JSON.stringify(p.depth) : ''] : [],
      ...(cam.rollDeg !== undefined ? { rollDeg: cam.rollDeg } : {}),
      // Bystanders and extras (shot_characters) join only when set, so a basis recorded before they existed still matches.
      ...(Array.isArray(v.bystanders) && v.bystanders.length || text(v.extras) ? { people: [].concat(v.bystanders || [], text(v.extras) ? [v.extras.trim()] : []) } : {}),
    };
  }
  /** The lines a video call voices or shows — every line but voiceover — as [speaker, delivery, text]. */
  function videoLines(s) {
    return (s && Array.isArray(s.narration) ? s.narration : []).filter(l => l && l.delivery !== 'voiceover').map(l => [l.speaker || '', l.delivery || '', l.tts || '']);
  }
  /** The recorded inputs that changed since this archived prompt was saved. */
  function promptDrift(s, isFocus) {
    const video = s && s.visual && s.visual.video, basis = video && video.promptBasis;
    if (!basis || typeof video.prompt !== 'string') return [];
    const now = promptBasis(s, isFocus);
    return Object.keys(now).filter(k => JSON.stringify(now[k]) !== JSON.stringify(basis[k]));
  }
  function guidedCheck(win, opts) {
    const blockers = executionCheck(win,false,opts?.sceneTimings,opts?.joinContext);
    if (blockers.length) return blockers;
    return blockers.concat(check(win, opts).map(f => ({...f, level: f.level === 'later' ? 'later' : 'warn'})));
  }
  const PRODUCTION_MODES = ['full_video','video_80','video_50','video_30','video_lt10','no_video'];
  const api = { VERSION, MOVING_JOIN_SECONDS, photoRoute, episodeTitle, validateRollDeg, COMPOSITION_SCHEMA, validateComposition, compositionNeeded, checkCompositions, compositionText, compositionSide, ownsEyeLine, FRAMING_SCHEMA, validateFraming, normalizeFraming, framingText, antiRecenteringLock, LIGHTING_SCHEMA, validateLighting, lightingText, lightingLockText, DEPTH_SCHEMA, guideDepth, shotDepthErrors, depthTargetErrors, validateDepth, depthNeeded, checkDepths, depthText, EYELINE_SCHEMA, validateEyeline, checkEyelines, eyelineNeeded, eyelineText, VOCAB: { SCALES: SIZES.slice(0, SIZES.indexOf('insert')), SIZES, ANGLES, TYPES, BEATS, INFO_TYPES, SHARE_TYPES, HOOK_TYPES, HOOK_FORMS, ARCS,
                                  RENDER_MODES, PRODUCTION_MODES, CHARGES_OPEN, CHARGES_CLOSE, TRANSITION_RE },
                check, sequenceRanges, replayReferences, sceneGeography, sceneBoundaries, joinOwner, modelJoin, sceneExitPlan, boundPictureBeat, sceneEditReview, sceneEditFindings, sceneBoundaryFindings, continuityReviews, timeMoves, timeDigest, actionLoad, shotCoverageSeconds, shotSpeakerFinding, shotBoundaryFinding, shotSentenceFinding, executionCheck, guidedCheck, castOf, outlineGaps, castGaps, iconGaps, imageGaps, shotImage, promptBasis, promptDrift, videoLines, sync, outline, slugOf, ownerOf };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.STRUCTURE_CONTRACT = api;
})(typeof window === 'object' ? window : globalThis);
