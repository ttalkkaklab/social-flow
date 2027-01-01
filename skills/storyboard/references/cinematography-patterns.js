'use strict';

/*
 * On-demand conditional cinematography comparisons distilled from 120 expert film,
 * television, animation, documentary and vertical short-form cases (#001-#120).
 *
 * Read-only lookup for director deliberation; never auto-assigns shot values,
 * never acts as a creative gate, and always defers to the deciding change.
 */

const VERSION = 'cinematography-patterns-v1';

const TOPICS = Object.freeze([
  { id: 'void_isolation', title: 'Isolation', summary: 'Scale contrast, negative space, short-siding, pull-back.' },
  { id: 'power_hierarchy', title: 'Hierarchy', summary: 'Height shifts, vertical staging, top shadow, axis flip.' },
  { id: 'suspense_pressure', title: 'Suspense', summary: 'Dead space, deep-plane threats, barriers, restricted POV.' },
  { id: 'panic_breakdown', title: 'Panic', summary: 'Disorientation, tight fill, body-locked chaos, vertigo.' },
  { id: 'intimate_confession', title: 'Intimacy', summary: 'Direct gaze, eye-level holds, micro-gestures, approach.' },
  { id: 'relational_fracture', title: 'Fracture', summary: 'Shared view vs single split, CU deferral, rack focus.' },
  { id: 'catharsis_reversal', title: 'Catharsis', summary: 'Confinement-to-open release, reaction-first reveals, lift.' },
  { id: 'action_kinetic', title: 'Action', summary: 'Cross-cut focal clarity and wide skill vs raw immersion.' },
  { id: 'deadpan_comedy', title: 'Comedy', summary: 'Static wide tableaux, flat symmetry, delayed CU, rhythm.' },
  { id: 'pov_format_control', title: 'POV & 9:16', summary: 'Object POV, held-time reversal, overhead, 9:16 depth.' },
]);

const TOPIC_IDS = Object.freeze(TOPICS.map(t => t.id));
const TOPIC_SET = new Set(TOPIC_IDS);

const PATTERNS = Object.freeze([
  {
    id: 'isolation.scale-void-or-short-sided-face',
    topics: ['void_isolation'],
    cue: 'A lone character faces emptiness, abandonment or existential smallness.',
    compare: [
      {
        choice: 'Offset lone figure inside dominant negative space (ELS/WS)',
        when: 'The surrounding absence, vast place or empty seat carries the feeling.',
        fieldsHint: 'size: els/ls, framing.balance: edge_isolated, depth: deep, cameraWork: camera.static or slow camera.dolly-out',
      },
      {
        choice: 'Short-sided MCU/CU pinned against the gaze edge',
        when: 'Internal alienation or trapped unease registers on the face while the room closes in.',
        fieldsHint: 'size: mcu/cu, framing.balance: short_sided, framing.leadRoom: short-sided, headroom: vast or tight',
      },
    ],
    inversion: 'An ELS filled with many figures reads as epic scale rather than loneliness; the same lone wide shot turns comedic if the staging mocks self-importance.',
    formatNotes: {
      '16:9': 'Place the lone figure on an outer third or far edge so horizontal emptiness stretches across the opposite half.',
      '9:16': 'Place a distant figure around the mid-lower safe band (clear of bottom captions) so vertical expanse dominates above; mirror short-siding to far-left clear of right UI.',
    },
    techniques: ['camera.static', 'camera.dolly-out', 'camera.high'],
    caseIds: ['#001', '#002', '#004', '#005', '#006', '#007'],
  },
  {
    id: 'isolation.abandonment-pullout-or-averted-camera',
    topics: ['void_isolation', 'relational_fracture'],
    cue: 'Shame, rejection or permanent separation leaves the character cut off from the world.',
    compare: [
      {
        choice: 'Slow pull-back away from the subject',
        when: 'Widening the gap after the reaction lands makes abandonment physical.',
        fieldsHint: 'size: ms to ls, cameraWork: camera.dolly-out, framing.negativeSpace: dominant',
      },
      {
        choice: 'Pan or hold away from the character onto an empty corridor or doorway',
        when: 'Withholding the face or letting the camera look away sharpens social humiliation or exclusion.',
        fieldsHint: 'cameraWork: camera.pan-left/camera.pan-right or camera.static, framing.foreground: frame-in-frame',
      },
    ],
    inversion: 'A pull-back that reveals a cheering crowd or vast horizon flips isolation into scale or liberation; let the newly revealed background decide the tone.',
    formatNotes: {
      '16:9': 'Let the widening frame expose empty lateral architecture, doorways or receding corridors.',
      '9:16': 'Prefer Z-axis pull-back down a hallway or doorway framing rather than wide sideways pans that cross the narrow frame too fast.',
    },
    techniques: ['camera.dolly-out', 'camera.pan-left', 'camera.pan-right', 'camera.static'],
    caseIds: ['#003', '#008', '#009', '#010', '#011', '#012'],
  },
  {
    id: 'hierarchy.vertical-angle-contrast',
    topics: ['power_hierarchy'],
    cue: 'One character intimidates, commands or structurally dominates another.',
    compare: [
      {
        choice: 'Low angle on the authority against high angle on the subordinate',
        when: 'The power gap is active right now and the shift from eye level marks who holds control.',
        fieldsHint: 'angle: low vs high (change on the turn), lighting: top-practical or high_contrast_low_key',
      },
      {
        choice: 'Physical vertical staging in one shared frame (stairs, standing vs seated)',
        when: 'Class or institutional hierarchy belongs to the environment itself rather than camera tilt.',
        fieldsHint: 'size: ls/mfs, angle: eye or subtle high/low, depth: deep',
      },
    ],
    inversion: 'A low angle against open sky with warm rim light elevates a hero; the same low angle under a heavy ceiling or shadowed eyes turns ominous or trapped.',
    formatNotes: {
      '16:9': 'Use architectural diagonals, ceiling lines or opposing shot/reverse-shot heights to separate ranks.',
      '9:16': 'Exploit vertical height (stairs, towering silhouette, overhead floor map), but temper steep low tilts on tight portrait CU to avoid harsh chin distortion.',
    },
    techniques: ['camera.low', 'camera.high', 'camera.overhead', 'camera.static'],
    caseIds: ['#013', '#014', '#015', '#016', '#018', '#019', '#020', '#021'],
  },
  {
    id: 'hierarchy.axis-reversal-or-closing-door',
    topics: ['power_hierarchy', 'relational_fracture'],
    cue: 'Control flips mid-conversation or an outsider is shut out of a closed circle.',
    compare: [
      {
        choice: 'Intentional 180-degree line crossing at the power flip',
        when: 'Screen-direction expectations are already firmly set and reversing sides signals lost control.',
        fieldsHint: 'lineCrossing.method: intentional, size: mcu/cu, cameraWork: camera.static or camera.arc',
      },
      {
        choice: 'Static observer view closed off by a door or foreground barrier',
        when: 'Finality and moral exclusion land harder when the outsider stays fixed as access closes.',
        fieldsHint: 'size: ms, framing.foreground: frame-in-frame, cameraWork: camera.static',
      },
    ],
    inversion: 'Breaking the 180-degree axis without a clear prior baseline reads as a continuity mistake rather than a power flip.',
    formatNotes: {
      '16:9': 'Establish left/right power positions clearly across at least two beats before crossing the axis.',
      '9:16': 'Keep singles tight and eyelines unmistakable when crossing the line, or use a foreground doorframe closing vertically across the view.',
    },
    techniques: ['camera.static', 'camera.arc', 'camera.handheld', 'camera.crash-zoom'],
    caseIds: ['#017', '#022', '#023', '#024'],
  },
  {
    id: 'suspense.dead-space-or-deep-planes',
    topics: ['suspense_pressure'],
    cue: 'A threat exists in the same space before the protagonist notices it.',
    compare: [
      {
        choice: 'Static wide frame with empty watch-zone or background figure in deep focus',
        when: 'Letting the viewer spot the danger first builds slow dread without telegraphing cuts.',
        fieldsHint: 'size: ls/ws, depth: deep (2-3 sharp planes), framing.negativeSpace.role: threat_watch, cameraWork: camera.static',
      },
      {
        choice: 'Tight foreground subject with delayed rack focus to the background doorway',
        when: 'The viewer and character should discover the threat together on a concrete sound or glance cue.',
        fieldsHint: 'size: mcu/cu, depth: shallow, focus: camera.rack-focus (from face to threat on cue)',
      },
    ],
    inversion: 'Holding an empty wide frame with a silent background reads as peaceful stillness unless an earlier clue or sightline tells the viewer to scan the void.',
    formatNotes: {
      '16:9': 'Leave an unguarded lateral third or deep doorway sharp behind an off-center subject.',
      '9:16': 'Place the threat in deep background center-top or behind a shoulder on the Z-axis, or use sky/ceiling expanse above a small foreground figure.',
    },
    techniques: ['camera.static', 'camera.rack-focus', 'camera.high', 'camera.low'],
    caseIds: ['#025', '#027', '#028', '#029', '#030', '#034', '#035'],
  },
  {
    id: 'suspense.restricted-pov-or-direct-scrutiny',
    topics: ['suspense_pressure'],
    cue: 'Paranoia, surveillance or psychological entrapment drives the beat.',
    compare: [
      {
        choice: 'Restricted POV or foreground-obscured voyeuristic framing',
        when: 'Limiting what the viewer can see mimics helplessness or being watched.',
        fieldsHint: 'view.mode: pov or view.perspective: voyeuristic, framing.foreground: frame-in-frame or partial-edge',
      },
      {
        choice: 'Direct-to-lens close-up or subtle horizon cant',
        when: 'A predator scrutinizes the protagonist directly or the whole moral world feels tilted.',
        fieldsHint: 'size: cu, view.perspective: direct (or rollDeg for subtle tilt), cameraWork: camera.static or camera.slow-zoom-in',
      },
    ],
    inversion: 'Direct lens gaze reads as terrifying intrusion under cold low-key stillness, yet flips into disarming warmth and honesty under soft light and vulnerable acting.',
    formatNotes: {
      '16:9': 'Anchor POV shots with an observer look and reaction cut unless disorientation is deliberate.',
      '9:16': 'Direct-to-lens MCU/CU feels even more invasive on a phone held in the hand; keep tilt angles modest so vertical edges remain legible.',
    },
    techniques: ['camera.pov', 'camera.slow-zoom-in', 'camera.dutch', 'camera.push-past'],
    caseIds: ['#026', '#031', '#032', '#033', '#036'],
  },
  {
    id: 'panic.vertigo-shift-or-body-locked-chaos',
    topics: ['panic_breakdown'],
    cue: 'Reality fractures or a character enters acute panic, shock or dissociation.',
    compare: [
      {
        choice: 'Dolly zoom on a stationary subject against deep background lines',
        when: 'One sudden realization warps the character’s sense of reality.',
        fieldsHint: 'size: mcu, depth: deep (corridor/landmarks behind), cameraWork: camera.dolly-zoom',
      },
      {
        choice: 'Body-locked SnorriCam or claustrophobic handheld CU with zero breathing room',
        when: 'Sensory overload, withdrawal or relentless stress traps the viewer inside the spiral.',
        fieldsHint: 'size: cu/choker, framing.balance: filled_eliminate, headroom: oppressive/cropped, cameraWork: camera.snorricam or camera.handheld',
      },
    ],
    inversion: 'Repeating dolly zooms or intense handheld shake across routine scenes numbs impact and reads as unstable camera operation rather than breakdown.',
    formatNotes: {
      '16:9': 'Give dolly zooms clear receding architectural lines behind the centered subject.',
      '9:16': 'Fill the narrow frame tightly with the face and compressed headroom; use brief handheld or single dolly-zoom hits rather than sustained lateral sway.',
    },
    techniques: ['camera.dolly-zoom', 'camera.snorricam', 'camera.handheld', 'camera.static'],
    caseIds: ['#037', '#038', '#042', '#043', '#045', '#048'],
  },
  {
    id: 'panic.fragmented-ecu-or-confined-symmetry',
    topics: ['panic_breakdown'],
    cue: 'Escalating dread erupts into sudden violence, paralysis or psychological confinement.',
    compare: [
      {
        choice: 'Rapid fragmented ECU/CU details around the impact',
        when: 'Letting the viewer assemble the shock from isolated details hits harder than one wide view.',
        fieldsHint: 'size: cu/ecu (rationed to the peak beat), cutRole: insert/reaction, cameraWork: camera.static or camera.handheld',
      },
      {
        choice: 'Rigid one-point symmetry or steep high-angle entrapment',
        when: 'Inescapable madness or paralysis needs cold, unblinking architectural confinement.',
        fieldsHint: 'framing.balance: centered_formal (with symmetry rationale), angle: high or low tracking, cameraWork: camera.follow or camera.static',
      },
    ],
    inversion: 'Strict one-point symmetry with flat pastel lighting flips from suffocating dread into whimsical deadpan comedy.',
    formatNotes: {
      '16:9': 'Contrast long symmetrical corridors against abrupt tight facial breaks.',
      '9:16': 'Tight vertical corridors and dark enclosing edges heighten claustrophobia naturally; avoid more than one ECU per scene outside a deliberate climax montage.',
    },
    techniques: ['camera.follow', 'camera.high', 'camera.static', 'camera.handheld'],
    caseIds: ['#039', '#040', '#041', '#044', '#046', '#047'],
  },
  {
    id: 'intimacy.direct-gaze-or-restrained-level',
    topics: ['intimate_confession'],
    cue: 'A guarded character lowers their armor, confesses or shares quiet human truth.',
    compare: [
      {
        choice: 'Eye-level MCU/CU with slow push-in or unblinking hold',
        when: 'Sustained facial honesty or direct lens address invites the viewer to lean in.',
        fieldsHint: 'size: mcu/cu, angle: eye, depth: shallow, cameraWork: camera.static or micro camera.dolly-in',
      },
      {
        choice: 'Seated low eye-level (tatami) static medium view with breathing pauses',
        when: 'Quiet dignity and domestic stillness carry deeper truth than forcing tears in close-up.',
        fieldsHint: 'size: ms/mcu, angle: eye (at seated eye height), cameraWork: camera.static',
      },
    ],
    inversion: 'Pushing in too early before a confession telegraphs melodrama; holding still or stepping in only on the deciding breath preserves sincerity.',
    formatNotes: {
      '16:9': 'Separate the speaker softly from background clutter with directional key light and an eye catchlight.',
      '9:16': 'Eye-level MCU is the native trust register on mobile; keep eyes near the upper third and avoid steep upward angles on close faces.',
    },
    techniques: ['camera.eye', 'camera.static', 'camera.dolly-in'],
    caseIds: ['#049', '#050', '#051', '#052', '#054', '#055', '#056', '#057', '#059', '#060'],
  },
  {
    id: 'intimacy.micro-gesture-or-visual-rhyme',
    topics: ['intimate_confession'],
    cue: 'A character is too shy, guilty or overwhelmed to express feeling directly on their face.',
    compare: [
      {
        choice: 'Detail CU on hesitant hands, shifting feet or averted gaze',
        when: 'Involuntary body language conveys shyness or guilt more truthfully than a frontal face.',
        fieldsHint: 'size: cu/ecu, cutRole: insert, depth: shallow, cameraWork: camera.static',
      },
      {
        choice: 'Repeated matched framing across time with changed light or spacing',
        when: 'The emotional arc spans years or returning visits and contrast does the storytelling.',
        fieldsHint: 'size: ms/ls, cameraWork: camera.static (explicit callback hold reason)',
      },
    ],
    inversion: 'Withholding the face too long when the viewer needs to read an explicit decision turns tender restraint into frustrating opacity.',
    formatNotes: {
      '16:9': 'Use soft foreground bokeh or window light to cushion intimate gestures.',
      '9:16': 'Vertical framing naturally isolates a hand holding a strap, shoes stepping back or a downward glance without losing legibility.',
    },
    techniques: ['camera.static', 'camera.eye'],
    caseIds: ['#053', '#058'],
  },
  {
    id: 'fracture.shared-or-single',
    topics: ['relational_fracture'],
    cue: 'A shared conversation or partnership cools into distance, exclusion or breakup.',
    compare: [
      {
        choice: 'Defer close-ups — hold shared MS/WS blocking until the breaking point',
        when: 'Physical approach, retreat and personal-space boundaries build pressure before a late CU hits.',
        fieldsHint: 'size: ms/mfs first, cut to cu only on the irreversible break, cameraWork: camera.static',
      },
      {
        choice: 'Progress from shared OTS/two-shot to isolated clean singles or frame barriers',
        when: 'Removing the partner’s shoulder or placing doorframes/glass between them visualizes emotional separation.',
        fieldsHint: 'view.mode: ots to clean three-quarter, framing.foreground: frame-in-frame, depth: shallow',
      },
    ],
    inversion: 'A clean single reads as intimate focus when preceded by warmth, or cold alienation when it abruptly strips away a shared two-shot.',
    formatNotes: {
      '16:9': 'Shift from balanced two-shots/three-shots to cropped edges that push the excluded partner out of the emotional frame.',
      '9:16': 'Start with Z-axis OTS depth keeping both present, then drop the foreground shoulder completely when the bond snaps.',
    },
    techniques: ['camera.static', 'camera.dolly-in', 'camera.pan-left', 'camera.pan-right'],
    caseIds: ['#061', '#062', '#063', '#065', '#066', '#067', '#070', '#071'],
  },
  {
    id: 'fracture.depth-layer-or-rack-shift',
    topics: ['relational_fracture', 'suspense_pressure'],
    cue: 'Power or emotional alignment shifts between foreground and background participants without cutting.',
    compare: [
      {
        choice: 'Deep-focus layered staging (foreground decision vs background affected party)',
        when: 'Keeping both planes simultaneously sharp exposes tragic irony or competing agendas.',
        fieldsHint: 'size: ls/ms, depth: deep (named foreground and background planes), cameraWork: camera.static',
      },
      {
        choice: 'Rack focus from speaker to silent listener on the decisive word',
        when: 'Transferring sharpness shifts audience empathy at the exact syllable of realization.',
        fieldsHint: 'size: ms/mcu, depth: shallow, focus: camera.rack-focus (from/to/on)',
      },
    ],
    inversion: 'Deep focus democratizes attention so the viewer compares both layers; shallow rack focus commands attention and hides the unselected plane.',
    formatNotes: {
      '16:9': 'Arrange I/L/A floor-plan triangles so foreground and background faces never occlude each other.',
      '9:16': 'Stack foreground and background subjects vertically on slightly offset halves so focus shifts stay cleanly legible on small screens.',
    },
    techniques: ['camera.static', 'camera.rack-focus', 'camera.dolly-in'],
    caseIds: ['#064', '#068', '#069', '#072'],
  },
  {
    id: 'catharsis.confinement-to-open-release',
    topics: ['catharsis_reversal'],
    cue: 'Long-built confinement, grief or suspense breaks open into freedom, triumph or tragedy at scale.',
    compare: [
      {
        choice: 'Tight confined setup releasing into rising crane-up or wide pull-back',
        when: 'Physical elevation and newly opened sky/space embody liberation or epic aftermath.',
        fieldsHint: 'size: tight to ls/els, cameraWork: camera.crane-up or camera.drone-pullback',
      },
      {
        choice: 'Reaction-first push-in followed by low-angle tilt-up reveal',
        when: 'Letting the viewer catch wonder on a human face first multiplies the scale of what enters frame.',
        fieldsHint: 'shot 1: mcu/cu camera.dolly-in; shot 2: ls/fs angle low camera.tilt-up',
      },
    ],
    inversion: 'A rising crane-up feels triumphant after escape under open sky, yet feels fatalistic or bleak when pulling away from defeat or a fallen figure.',
    formatNotes: {
      '16:9': 'Let horizontal expanses and sweeping vertical cranes contrast directly with earlier tight interiors.',
      '9:16': 'Tilt-up reveals and upward crane lifts play directly to vertical height; open the upper frame decisively after compressed headroom.',
    },
    techniques: ['camera.crane-up', 'camera.drone-pullback', 'camera.tilt-up', 'camera.dolly-in'],
    caseIds: ['#073', '#074', '#075', '#076', '#080', '#084'],
  },
  {
    id: 'catharsis.fluid-transcendence-or-still-wonder',
    topics: ['catharsis_reversal', 'intimate_confession'],
    cue: 'Seduction, epiphany, heroic awakening or serene awe suspends ordinary time.',
    compare: [
      {
        choice: 'Unbroken gliding Steadicam/follow or 360-degree heroic arc',
        when: 'Continuous momentum, intoxication or collective triumph carries the viewer inside the rush.',
        fieldsHint: 'size: fs/ms, cameraWork: camera.follow, camera.reverse-tracking or camera.arc',
      },
      {
        choice: 'Unhurried static wide hold or slow meditative drift (ma / negative time)',
        when: 'Stillness, ambient nature and breathing room produce deeper awe than camera spectacle.',
        fieldsHint: 'size: ls/els, cameraWork: camera.static or slow camera.side-tracking',
      },
    ],
    inversion: 'An unbroken long take creates euphoric seduction in a glamorous club, yet induces exhausting dread in a wartime trench; pace and environment flip the charge.',
    formatNotes: {
      '16:9': 'Maintain clear foreground parallax during glides or ample environmental calm during holds.',
      '9:16': 'Forward follow paths along doorways/corridors translate cleanly to portrait; slow lateral drifts so vertical edges do not strobe.',
    },
    techniques: ['camera.follow', 'camera.reverse-tracking', 'camera.arc', 'camera.static', 'camera.side-tracking'],
    caseIds: ['#077', '#078', '#079', '#081', '#082', '#083'],
  },
  {
    id: 'action.readable-clarity-vs-visceral-immersion',
    topics: ['action_kinetic'],
    cue: 'High-stakes combat, chase or physical skill must either read cleanly or overwhelm the senses.',
    compare: [
      {
        choice: 'Stable wide/full framing or cross-cut center alignment',
        when: 'Authentic physical skill, spatial geography and rapid readability drive the thrill.',
        fieldsHint: 'size: fs/mfs/ls, framing.subjectPlacement.horizontal: center, cameraWork: camera.static or camera.side-tracking',
      },
      {
        choice: 'Close handheld/wide tracking inside the threat with minimal cuts',
        when: 'Survival panic, real-time exhaustion and tactile impact outweigh choreographic overview.',
        fieldsHint: 'size: ms/mcu, cameraWork: camera.handheld, camera.follow or camera.relay',
      },
    ],
    inversion: 'Tight shaky coverage creates raw adrenaline only after geography is clear; without spatial anchors it turns into confusing chaos cinema.',
    formatNotes: {
      '16:9': 'Lateral tracking profiles and centered horizon vectors keep fast multi-cut chases effortless to track.',
      '9:16': 'Replace rapid horizontal pans with Z-axis approach/retreat, vertical staging or center-locked contact beats so action stays inside the narrow frame.',
    },
    techniques: ['camera.static', 'camera.side-tracking', 'camera.handheld', 'camera.follow', 'camera.relay'],
    caseIds: ['#085', '#086', '#087', '#088', '#089', '#090', '#091', '#092', '#093', '#094'],
  },
  {
    id: 'action.rhythmic-whip-or-hero-orbit',
    topics: ['action_kinetic', 'catharsis_reversal'],
    cue: 'An intense duel, performance climax or team rally peaks in rhythmic momentum.',
    compare: [
      {
        choice: 'Same-scale whip pans and punctuated impact details',
        when: 'Kinetic call-and-response rhythm between combatants or instruments drives stress.',
        fieldsHint: 'cameraWork: camera.whip-pan (match size at both ends), accents: camera.impact-shake or camera.speed-ramp',
      },
      {
        choice: 'Low-angle 360-degree arc uniting the ensemble',
        when: 'Solidarity and heroic scale peak in a single unbroken sweep.',
        fieldsHint: 'size: fs/mfs, angle: low, cameraWork: camera.arc',
      },
    ],
    inversion: 'Whip pans read as hyperactive comedy on trivial everyday props, yet turn into suffocating combat stress on sweat, blood and shouting.',
    formatNotes: {
      '16:9': 'Use wide lateral whip arcs and group orbits that reveal surrounding threats.',
      '9:16': 'Keep whip pans brief and land squarely on a center-framed face or impact detail; keep group orbits tight enough to read faces.',
    },
    techniques: ['camera.whip-pan', 'camera.arc', 'camera.impact-shake', 'camera.speed-ramp'],
    caseIds: ['#095', '#096'],
  },
  {
    id: 'comedy.wide-tableau-or-deadpan-cu',
    topics: ['deadpan_comedy'],
    cue: 'Physical mishap, ironic contrast or absurd restraint delivers visual humor.',
    compare: [
      {
        choice: 'Unbroken static wide/full shot or flat straight-on symmetry',
        when: 'Geographical cause-and-effect, physical stakes or rigid order clashing with absurdity is the joke.',
        fieldsHint: 'size: ls/fs, angle: eye, framing.balance: centered_formal (with deadpan rationale), depth: deep, cameraWork: camera.static',
      },
      {
        choice: 'Hold wide through the mishap, then cut to a deadpan CU reaction or lens glance',
        when: 'A tiny suppressed expression or fourth-wall look delivers the punchline after the event.',
        fieldsHint: 'cutRole: reaction, size: mcu/cu, view.perspective: direct (for mockumentary glance), cameraWork: camera.static',
      },
    ],
    inversion: 'Cutting to a close-up during physical danger destroys comedic distance and flips the beat toward tragedy; hold wide until the payoff lands.',
    formatNotes: {
      '16:9': 'Deep-focus wide tableaux let multiple background gags play simultaneously.',
      '9:16': 'Full-body standing gags fit 9:16 naturally; place background irony above or behind the oblivious subject rather than far to the sides.',
    },
    techniques: ['camera.static', 'camera.eye'],
    caseIds: ['#097', '#098', '#100', '#104', '#106', '#107', '#108'],
  },
  {
    id: 'comedy.rhythmic-ecu-or-awkward-zoom',
    topics: ['deadpan_comedy'],
    cue: 'Trivial actions, social hypocrisy or rapid tonal irony supply comedic punctuation.',
    compare: [
      {
        choice: 'Hyper-dramatic macro ECU, whip pan or crash zoom on a mundane object',
        when: 'Treating an ordinary task with blockbuster intensity creates rhythmic surprise.',
        fieldsHint: 'size: ecu/cu, cutRole: insert, cameraWork: camera.crash-zoom or camera.whip-pan',
      },
      {
        choice: 'Abrupt, unpolished zoom during a static long-take conversation',
        when: 'Exposing awkward pretension or puncturing cinematic polish is the satirical point.',
        fieldsHint: 'size: ms to mcu, cameraWork: camera.slow-zoom-in or camera.crash-zoom',
      },
    ],
    inversion: 'A sudden crash zoom lands as comedic punctuation in satire, yet reads as jarring amateurism inside an earnest dramatic confession.',
    formatNotes: {
      '16:9': 'Match object screen positions across rapid whip pans and graphic transitions.',
      '9:16': 'Macro inserts and quick punch-in zooms read crisply on phones when centered cleanly inside the UI safe zone.',
    },
    techniques: ['camera.crash-zoom', 'camera.whip-pan', 'camera.slow-zoom-in', 'camera.dolly-in'],
    caseIds: ['#099', '#101', '#102', '#103', '#105'],
  },
  {
    id: 'control.object-pov-or-held-time-reversal',
    topics: ['pov_format_control'],
    cue: 'Perspective shift, waiting time or cold narrative closure carries the turning point.',
    compare: [
      {
        choice: 'Inside-object POV or 90-degree overhead rising closure',
        when: 'Stepping outside human eye height ritualizes a process or seals fate objectively.',
        fieldsHint: 'view.perspective: inside-object or angle: overhead, cameraWork: camera.static or camera.crane-up',
      },
      {
        choice: 'Extended static hold past the expected cut point',
        when: 'Letting silence linger turns initial triumph into doubt without a single new line or move.',
        fieldsHint: 'size: ms/mcu, cameraWork: camera.static (explicit reason naming the post-beat turn)',
      },
    ],
    inversion: 'Cutting away immediately locks the opening emotion in place; holding past comfort flips joy to unease or tension to dark humor.',
    formatNotes: {
      '16:9': 'Overhead retreats turn rooms and bodies into clean geometric maps of closure.',
      '9:16': 'Overhead table/floor geometry fills portrait screens cleanly; keep held-time reversals anchored on readable eyes so viewers stay through the silence.',
    },
    techniques: ['camera.pov', 'camera.overhead', 'camera.crane-up', 'camera.static'],
    caseIds: ['#109', '#110', '#111', '#112', '#113', '#114', '#115'],
  },
  {
    id: 'control.portrait-9x16-hook-and-depth',
    topics: ['pov_format_control', 'intimate_confession'],
    cue: 'A vertical 9:16 scene must establish clarity, dialogue intimacy and visual hook in narrow width.',
    compare: [
      {
        choice: 'Vertical depth stacking (foreground clue, midground subject, upper context)',
        when: 'A multi-layer beat needs space and objects readable together without shrinking faces side by side.',
        fieldsHint: 'size: mfs/ms, depth: moderate or deep, framing.foreground: prop-foreground or ots-shoulder',
      },
      {
        choice: 'Upper-third eye-level MCU hook with tight singles or Z-axis OTS',
        when: 'Early thumb-stop clarity and facial readability win over full-room geography.',
        fieldsHint: 'size: mcu/cu, angle: eye, framing.subjectPlacement.vertical: upper or mid, cameraWork: camera.static or micro camera.dolly-in',
      },
    ],
    inversion: 'Copying horizontal side-by-side two-shots or fast left-right pans into 9:16 shrinks expressions and pushes faces under social UI buttons.',
    formatNotes: {
      '16:9': 'Use conventional horizontal thirds and lateral sightlines when delivering widescreen.',
      '9:16': 'Keep critical eyes and cues within the central/upper safe zone (above bottom 25% captions and left of right 15% buttons); use depth and vertical height over width.',
    },
    techniques: ['camera.eye', 'camera.static', 'camera.dolly-in', 'camera.tilt-up'],
    caseIds: ['#116', '#117', '#118', '#119', '#120'],
  },
]);

function listPatternIndex() {
  const counts = Object.create(null);
  for (const p of PATTERNS) {
    for (const topic of p.topics) counts[topic] = (counts[topic] || 0) + 1;
  }
  return {
    version: VERSION,
    topics: TOPICS.map(t => ({
      id: t.id,
      title: t.title,
      summary: t.summary,
      patternCount: counts[t.id] || 0,
    })),
  };
}

function queryPatterns(options = {}) {
  const { topic, format, limit } = options || {};
  if (!topic) return listPatternIndex();
  if (!TOPIC_SET.has(topic)) {
    throw new Error(`glossary_pattern_topic_invalid: unknown topic "${topic}". Choose one of: ${TOPIC_IDS.join(', ')}.`);
  }
  if (format !== undefined && format !== '16:9' && format !== '9:16') {
    throw new Error(`glossary_pattern_format_invalid: unsupported format "${format}". Choose "16:9" or "9:16".`);
  }
  const cap = limit === undefined ? 3 : Math.min(Math.max(Math.trunc(Number(limit)), 1), 5);
  const matched = PATTERNS.filter(p => p.topics.includes(topic));
  const patterns = matched.slice(0, cap).map(p => {
    const { formatNotes, ...rest } = p;
    return format ? { ...rest, formatNote: formatNotes[format] } : { ...rest, formatNotes };
  });
  return {
    version: VERSION,
    topic,
    ...(format ? { format } : {}),
    totalMatched: matched.length,
    patterns,
  };
}

module.exports = {
  VERSION,
  TOPICS,
  TOPIC_IDS,
  PATTERNS,
  listPatternIndex,
  queryPatterns,
};
