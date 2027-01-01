// Shared emotional lighting contract, compiler, Blender rig mapper, and snapshot helpers.
// Consumed by server TypeScript (createRequire), Node references, and storyboard-html-template.html (UMD).
(function (root) {
  'use strict';

  const MODES = ['inherit_scene', 'angle_and_exposure', 'motivated_change'];
  const KEY_DIRECTIONS = [
    'camera-left', 'camera-right', 'top-practical',
    'rear-left-rim', 'rear-right-rim', 'rear-backlight',
    'under-screen', 'window-side', 'ambient-diffused',
  ];
  const CONTRAST_LEVELS = ['flat_neutral', 'natural_soft', 'sculpted_3to1', 'high_contrast_low_key', 'silhouette_rim'];
  const FACE_EXPOSURES = ['even', 'side_shadow_half', 'front_in_shadow_rim_only', 'motivated_underlit', 'not_applicable'];
  const BACKLIGHT_TARGETS = ['hair_and_shoulders', 'silhouette_edge', 'rain_and_mist'];
  const EYE_LIGHT_MODES = ['natural', 'pinpoint_catchlight', 'screen_reflection', 'window_reflection', 'suppressed_threat', 'not_applicable'];
  const BACKGROUND_FALLOFFS = ['match_subject', 'soft_dim', 'dark_suppressed', 'void_isolation'];
  const DARKNESS_ZONES = ['none', 'look_direction', 'behind_subject', 'enclosing_edges'];
  const SOURCE_KINDS = ['practical', 'window', 'neon', 'screen', 'sky', 'vehicle', 'fire', 'spill'];
  const LIGHTING_ARCS = ['steady', 'deepening_contrast', 'closing_in', 'release_open', 'motivated_shift'];
  const BASE_EXPOSURES = ['high_key', 'balanced', 'low_key'];
  const CAST_TARGETS = ['eyes', 'face', 'hands', 'table'];

  const EXPRESSIVE_CONTRASTS = new Set(['sculpted_3to1', 'high_contrast_low_key', 'silhouette_rim']);
  const EXPRESSIVE_FACES = new Set(['side_shadow_half', 'front_in_shadow_rim_only', 'motivated_underlit']);
  const EXPRESSIVE_EYES = new Set(['pinpoint_catchlight', 'screen_reflection', 'window_reflection', 'suppressed_threat']);
  const DARK_FALLOFFS = new Set(['dark_suppressed', 'void_isolation']);

  const text = value => (typeof value === 'string' ? value.trim() : '');
  const cleanClause = value => text(value).replace(/[.\s]+$/, '');

  const ABSTRACT_LIGHT_RE = /\b(?:dramatic|cinematic|moody|emotional|atmospheric|intense|artistic|aesthetic)\s+lighting\b/i;
  const PHYSICAL_LIGHT_CUE_RE = /\b(?:camera-left|camera-right|backlight|backlit|rim\s*light|window|lamp|neon|screen|sun|moon|candle|overhead|practical|shadow|falloff|catchlight|reflection|silhouette|key\s+from|from\s+behind|from\s+above|from\s+below|side\s+light)\b/i;

  function isAbstractLightingProse(value) {
    const s = text(value);
    return Boolean(s && ABSTRACT_LIGHT_RE.test(s) && !PHYSICAL_LIGHT_CUE_RE.test(s));
  }

  /** Strip editorial fields (reason, arcNote) so render/basis hashes depend only on physical lighting state. */
  function physicalShotLighting(lighting) {
    if (!lighting || typeof lighting !== 'object') return undefined;
    const copy = {};
    for (const key of [
      'mode', 'keyDirection', 'contrastLevel', 'faceExposure', 'backlight',
      'eyeLight', 'backgroundFalloff', 'motivatedLightProp', 'negativeSpaceDarkness',
      'inShotChange', 'carryToNext',
    ]) {
      if (lighting[key] !== undefined) copy[key] = lighting[key];
    }
    return Object.keys(copy).length ? copy : undefined;
  }

  function physicalSceneLightingSpec(spec) {
    if (!spec || typeof spec !== 'object') return undefined;
    const copy = {};
    for (const key of ['ambientBase', 'baseExposure', 'motivatedSources', 'arc']) {
      if (spec[key] !== undefined) copy[key] = spec[key];
    }
    return Object.keys(copy).length ? copy : undefined;
  }

  /** True when a shot or its owning scene carries structured lighting (opt-in v2 contract). */
  function hasStructuredLighting(scene, card) {
    return Boolean(card?.shot?.lighting || scene?.directionDefaults?.lightingSpec);
  }

  /**
   * Resolve the full ordered scene BEFORE slicing/projecting for single-shot calls.
   * Returns an object keyed by shotId (and array in scene order) so callers never lose
   * upstream `carryToNext` state or mutate enumerable direction rows.
   *
   * Precedence:
   * 1. Explicit `card.shot.lighting` (mode === 'inherit_scene' resets carry and returns to scene)
   * 2. Legacy `card.shot.light` (when no structured `card.shot.lighting` is set)
   * 3. Single-successor carried terminal structured state from the immediately preceding shot with `carryToNext: true`
   * 4. Scene `directionDefaults.lightingSpec` / `directionDefaults.lighting`
   * 5. Legacy `card.shot.space.light`
   */
  function resolveSceneLighting(scene, cards) {
    const list = Array.isArray(cards) ? cards : [];
    const sceneSpec = physicalSceneLightingSpec(scene?.directionDefaults?.lightingSpec);
    const sceneLegacyText = text(scene?.directionDefaults?.lighting);
    const byId = Object.create(null);
    const ordered = [];
    let carried = undefined;

    for (let i = 0; i < list.length; i++) {
      const card = list[i] || {};
      const shotId = card.id || ('shot-' + (i + 1));
      const rawShotLighting = physicalShotLighting(card.shot?.lighting);
      const legacyShotLight = text(card.shot?.light);
      const legacySpaceLight = text(card.shot?.space?.light);

      let source = 'none';
      let activeSpec = undefined;
      let structured = false;
      let ownLight = false;
      let legacyText = '';
      let carryConsumed = false;

      if (rawShotLighting) {
        structured = true;
        if (rawShotLighting.mode === 'inherit_scene') {
          source = sceneSpec || sceneLegacyText ? 'scene' : 'none';
          activeSpec = undefined;
          ownLight = false;
          carried = undefined;
        } else {
          source = 'shot';
          activeSpec = rawShotLighting;
          ownLight = true;
          carried = rawShotLighting.carryToNext ? terminalCarriedState(rawShotLighting) : undefined;
        }
      } else if (legacyShotLight) {
        source = 'shot';
        legacyText = legacyShotLight;
        ownLight = true;
        carried = undefined;
      } else if (carried) {
        source = 'carry';
        structured = true;
        activeSpec = carried;
        ownLight = true;
        carryConsumed = true;
        // Single-successor carry unless explicitly renewed by this shot.
        carried = undefined;
      } else if (sceneSpec) {
        source = 'scene';
        structured = true;
        ownLight = false;
      } else if (sceneLegacyText) {
        source = 'scene';
        legacyText = sceneLegacyText;
        ownLight = false;
      } else if (legacySpaceLight) {
        source = 'legacy_space';
        legacyText = legacySpaceLight;
        ownLight = false;
      }

      const sculpted = Boolean(
        activeSpec && (
          EXPRESSIVE_CONTRASTS.has(activeSpec.contrastLevel) ||
          EXPRESSIVE_FACES.has(activeSpec.faceExposure) ||
          EXPRESSIVE_EYES.has(activeSpec.eyeLight?.mode) ||
          DARK_FALLOFFS.has(activeSpec.backgroundFalloff) ||
          Boolean(activeSpec.backlight) ||
          Boolean(activeSpec.motivatedLightProp)
        )
      ) || Boolean(sceneSpec && sceneSpec.baseExposure === 'low_key');

      const isHighContrast = Boolean(
        activeSpec && (
          activeSpec.contrastLevel === 'high_contrast_low_key' ||
          activeSpec.contrastLevel === 'silhouette_rim' ||
          activeSpec.faceExposure === 'front_in_shadow_rim_only' ||
          activeSpec.backgroundFalloff === 'void_isolation'
        )
      ) || Boolean(sceneSpec && sceneSpec.baseExposure === 'low_key');

      const requiresSheetDecoupling = Boolean(
        structured && (
          sculpted ||
          (activeSpec && activeSpec.contrastLevel && activeSpec.contrastLevel !== 'flat_neutral') ||
          (activeSpec && activeSpec.faceExposure && activeSpec.faceExposure !== 'even') ||
          ownLight
        )
      );

      const entry = {
        shotId,
        source,
        structured,
        ownLight,
        carryConsumed,
        sculpted,
        isHighContrast,
        requiresSheetDecoupling,
        spec: activeSpec,
        sceneSpec,
        legacyText,
        sceneLegacyText,
        summary: summarizeLighting({ source, structured, spec: activeSpec, sceneSpec, legacyText, sceneLegacyText }),
      };
      byId[shotId] = entry;
      ordered.push(entry);
    }

    return { byId, ordered, sceneSpec };
  }

  /**
   * When carrying to the next shot, keep the terminal physical state (not the in-shot trigger/before).
   * Drop camera-relative `keyDirection` only when a source has a fixed worldPosition (re-derived in Blender),
   * while preserving contrast, faceExposure, backlight, eyeLight, backgroundFalloff and motivatedLightProp.
   */
  function terminalCarriedState(spec) {
    const next = { ...spec, carryToNext: false };
    if (spec.inShotChange) {
      if (spec.inShotChange.afterState && typeof spec.inShotChange.afterState === 'object') {
        Object.assign(next, spec.inShotChange.afterState);
      }
      delete next.inShotChange;
    }
    return next;
  }

  /** Resolve one shot using precomputed map if present, else resolving full scene cards. */
  function resolveShotLighting(scene, cards, shotId, precomputed) {
    if (precomputed && shotId && precomputed.byId && precomputed.byId[shotId]) {
      return precomputed.byId[shotId];
    }
    const resolved = resolveSceneLighting(scene, cards);
    return (shotId && resolved.byId[shotId]) || resolved.ordered[0] || {
      shotId: shotId || 'shot-1',
      source: 'none',
      structured: false,
      ownLight: false,
      carryConsumed: false,
      sculpted: false,
      isHighContrast: false,
      requiresSheetDecoupling: false,
      spec: undefined,
      sceneSpec: physicalSceneLightingSpec(scene?.directionDefaults?.lightingSpec),
      legacyText: '',
      sceneLegacyText: text(scene?.directionDefaults?.lighting),
      summary: '',
    };
  }

  /**
   * Determine whether a guide frame falls after an in-shot lighting change cue.
   * Never guesses blindly from `guideFrame > 1`: uses explicit `guide.lightingPhase`,
   * then matches `inShotChange.onMomentId` against ordered `card.moments` & `guide.momentIds`.
   */
  function guideLightingPhase(card, guide) {
    if (!card?.shot?.lighting?.inShotChange) return 'start';
    if (guide?.lightingPhase === 'before' || guide?.lightingPhase === 'after') return guide.lightingPhase;
    const isOpening = !guide || guide.cameraAnchor === 'start' || (Array.isArray(guide.triggers) && guide.triggers.includes('opening'));
    if (isOpening) return 'before';
    const onMomentId = text(card.shot.lighting.inShotChange.onMomentId);
    const moments = Array.isArray(card.moments) ? card.moments : [];
    if (onMomentId && Array.isArray(guide?.momentIds) && guide.momentIds.length) {
      if (moments.length) {
        const cueIdx = moments.findIndex(m => m && m.id === onMomentId);
        if (cueIdx >= 0) {
          const coveredIdxs = guide.momentIds
            .map(id => moments.findIndex(m => m && m.id === id))
            .filter(idx => idx >= 0);
          if (coveredIdxs.length) {
            const earliest = Math.min(...coveredIdxs);
            return earliest >= cueIdx ? 'after' : 'before';
          }
        }
      } else if (guide.momentIds.includes(onMomentId)) {
        return 'after';
      }
    }
    if (guide?.cameraAnchor === 'end' && !onMomentId) return 'after';
    return 'before';
  }

  const KEY_PHRASES = {
    'camera-left': 'directional key light from camera-left',
    'camera-right': 'directional key light from camera-right',
    'top-practical': 'overhead practical light from directly above',
    'rear-left-rim': 'rear-left backlight grazing from behind on camera-left',
    'rear-right-rim': 'rear-right backlight grazing from behind on camera-right',
    'rear-backlight': 'strong backlight coming from behind the subject',
    'under-screen': 'upward glow from the lit screen below',
    'window-side': 'directional window light cutting across from the window side',
    'ambient-diffused': 'soft diffused ambient light',
  };

  const STYLE_LIGHT_VOCAB = {
    photoreal: {
      sideShadow: 'sculpting one side of the face while the far cheek drops into deep natural shadow',
      frontShadowRim: 'leaving the front of the face steeped in deep shadow while crisp rim light outlines the hair and shoulders',
      underlit: 'lifting only the lower face and brow ridge with focused upward glow against surrounding shadow',
      rimHair: 'crisp specular rim light along the shoulders and hair edges',
      rimEdge: 'bright rim light tracing the silhouette edge',
      rimRain: 'backlit glow catching falling rain and fine mist',
      darkBg: 'the background falls off into dark, out-of-focus shadow',
      voidBg: 'everything around the subject drops into near-black darkness',
      pinpointEye: 'only one tiny pinpoint catchlight glints inside the shadowed eyes',
      screenEye: 'the glowing screen reflects sharply inside the pupils',
      windowEye: 'distant window light reflects softly inside the eyes',
      threatEye: 'the eyes remain dark inside deep brow shadow',
    },
    webtoon: {
      sideShadow: 'dividing the face with a bold dark cel-shadow plane across the far cheek',
      frontShadowRim: 'casting the front face into deep cel shadow while a crisp high-contrast rim stroke traces the hair and shoulders',
      underlit: 'highlighting only the chin, nose bridge and lower lashes with upward screen glow against deep drawn shadow',
      rimHair: 'thin luminous rim highlights along the hair and shoulder contours',
      rimEdge: 'crisp rim outline separating the silhouette from darkness',
      rimRain: 'luminous rain streaks catching the backlight',
      darkBg: 'the illustrated background recedes into dark low-detail shadow gradient',
      voidBg: 'the surrounding frame drops into solid deep ink-dark shadow',
      pinpointEye: 'a single tiny white highlight dot gleams inside the darkened irises',
      screenEye: 'a small luminous screen reflection shines inside the drawn eyes',
      windowEye: 'a crisp tiny window highlight glints in the eyes',
      threatEye: 'the eyes stay veiled in dark brow shadow',
    },
    'toon-3d': {
      sideShadow: 'sculpting one side of the face with warm-cool shadow contrast while the far cheek falls into soft deep shade',
      frontShadowRim: 'dropping the front face into rich shadowed contrast while a clean luminous rim light wraps the hair and shoulders',
      underlit: 'casting focused upward glow onto the lower face and cheeks while the upper head stays in shadow',
      rimHair: 'clean luminous rim highlight tracing the stylized hair and shoulders',
      rimEdge: 'bright rim separation around the character silhouette',
      rimRain: 'backlit droplets and atmospheric haze glowing behind the figure',
      darkBg: 'the 3D background falls into dark shadowed bokeh',
      voidBg: 'the surrounding set recedes into deep dark shadow',
      pinpointEye: 'one small specular catchlight glints inside the shadowed eyes',
      screenEye: 'the glowing screen reflects clearly on the glossy eyes',
      windowEye: 'outside light reflects gently in the large eyes',
      threatEye: 'deep brow shadow dims the eyes',
    },
    claymation: {
      sideShadow: 'raking light across the sculpted clay face so thumbprint texture emerges and the far side drops into deep shadow',
      frontShadowRim: 'keeping the clay face in deep shadow while a focused miniature backlight rims the hair and shoulders',
      underlit: 'illuminating only the sculpted chin and brow from below with a tiny practical glow',
      rimHair: 'focused miniature rim light along the clay hair and shoulders',
      rimEdge: 'strong silhouette rim across the sculpted edges',
      rimRain: 'miniature backlight catching atmospheric mist',
      darkBg: 'the miniature set falls rapidly into deep dark falloff behind the figure',
      voidBg: 'the miniature background drops into dark unlit shadow',
      pinpointEye: 'one tiny pinpoint highlight glints on the dark glossy bead eyes',
      screenEye: 'a miniature screen glow reflects on the bead eyes',
      windowEye: 'a tiny window glint catches the bead eyes',
      threatEye: 'the eyes rest deep in unlit brow shadow',
    },
    'ink-wash': {
      sideShadow: 'splitting the face between pale rice-paper highlight and dense dark ink-wash shadow',
      frontShadowRim: 'veiling the face in deep sumi ink shadow while a thin pale paper-white rim separates the hair and shoulders',
      underlit: 'leaving pale washed glow beneath the chin against heavy dark ink shading',
      rimHair: 'a fine pale paper-white contour separating hair and shoulders from dark wash',
      rimEdge: 'a crisp luminous paper edge along the ink silhouette',
      rimRain: 'pale mist and ink rain catching light behind the figure',
      darkBg: 'the background dissolves into heavy dark ink wash',
      voidBg: 'the surrounding rice paper yields to deep solid ink shadow',
      pinpointEye: 'one tiny untouched paper-white fleck gleams inside each dark ink eye',
      screenEye: 'a small pale light reflects on the dark ink pupil',
      windowEye: 'a tiny pale reflection glints on the eye',
      threatEye: 'heavy dark ink shadow covers the eyes',
    },
    'paper-cutout': {
      sideShadow: 'stepping paper layers into distinct bright and deep shadow tones across the face',
      frontShadowRim: 'keeping the front cutout figure in deep shade while backlighting glows between separated paper layers behind the shoulders',
      underlit: 'washing the lower cutout plane in focused upward glow with deep cast shadows above',
      rimHair: 'backlit paper-edge glow tracing the hair and shoulder cutout',
      rimEdge: 'strong backlit halo between stacked paper silhouettes',
      rimRain: 'glowing cutout rain layers catching backlight',
      darkBg: 'rear paper layers step down into dark muted silhouettes',
      voidBg: 'deep dark paper backdrop isolates the lit cutout plane',
      pinpointEye: 'a tiny bright accent dot catches the eye',
      screenEye: 'a focused pale glow reflects on the eye cutout',
      windowEye: 'a crisp light accent touches the eye',
      threatEye: 'deep cutout shadow conceals the eyes',
    },
    'arcade-2d': {
      sideShadow: 'blocking the sprite face into sharp lit and deep dark cel-shaded halves',
      frontShadowRim: 'keeping the sprite face in deep dark shading with crisp 2-pixel rim highlights along the hair and shoulders',
      underlit: 'casting sharp upward pixel glow under the jaw against dark cel shading',
      rimHair: 'crisp bright rim-light pixels tracing the hair and shoulders',
      rimEdge: 'high-contrast rim highlight around the sprite silhouette',
      rimRain: 'bright backlit rain pixels streaking behind the sprite',
      darkBg: 'the layered parallax background steps down into dark muted shadow tones',
      voidBg: 'the stage backdrop drops into near-black darkness',
      pinpointEye: 'a single bright pixel glint shines inside each shadowed eye',
      screenEye: 'a small glowing screen reflection gleams in the sprite eyes',
      windowEye: 'a crisp highlight pixel reflects in the eyes',
      threatEye: 'dark visor-like brow shadow hides the eyes',
    },
    'cinematic-miniature': {
      sideShadow: 'directional miniature light sculpting one side while the far side drops into crisp scaled shadow',
      frontShadowRim: 'holding the front face in deep miniature shadow with a focused rim light along the shoulders and hair',
      underlit: 'casting focused tiny practical glow upward across the lower face',
      rimHair: 'crisp miniature rim light tracing hair and shoulders',
      rimEdge: 'sharp backlit rim separating the miniature silhouette',
      rimRain: 'backlit mist and rain across the diorama',
      darkBg: 'the diorama background falls into dark shallow-focus shadow',
      voidBg: 'the surrounding diorama recedes into near-black darkness',
      pinpointEye: 'one tiny catchlight glints on the miniature eyes',
      screenEye: 'the tiny glowing screen reflects on the eyes',
      windowEye: 'window spill reflects softly on the eyes',
      threatEye: 'deep overhead shadow dims the eyes',
    },
  };

  function resolveSourceDetail(resolved, sourceId) {
    const sources = resolved?.sceneSpec?.motivatedSources;
    if (!Array.isArray(sources) || !sourceId) return undefined;
    return sources.find(s => s && s.id === sourceId);
  }

  /**
   * Compile positive physical English lighting prose for image generation (`shot_image`).
   * Strictly avoids NEG_RE directives and allocentric phrasing.
   * Scopes face/eye clauses strictly to `visibleFace` / `visibleEyes` so rear views & hand inserts never hallucinate faces.
   */
  function compileImageLighting(resolved, options = {}) {
    if (!resolved || !resolved.structured) return '';
    const stylePreset = options.stylePreset || 'photoreal';
    const phase = options.phase || 'start';
    const visibleFace = options.visibleFace !== undefined ? Boolean(options.visibleFace)
      : options.hasVisibleFace !== undefined ? Boolean(options.hasVisibleFace) : true;
    const visibleEyes = options.visibleEyes !== undefined ? Boolean(options.visibleEyes)
      : options.hasEyeFocus !== undefined ? Boolean(options.hasEyeFocus) : visibleFace;
    const hasPeople = options.hasPeople !== undefined ? Boolean(options.hasPeople)
      : options.faceCount !== undefined ? Number(options.faceCount) > 0 : true;
    const vocab = STYLE_LIGHT_VOCAB[stylePreset] || STYLE_LIGHT_VOCAB.photoreal;
    const baseSpec = resolved.spec;
    const sceneSpec = resolved.sceneSpec;
    const effectiveSpec = baseSpec && phase === 'after' && baseSpec.inShotChange?.afterState
      ? { ...baseSpec, ...baseSpec.inShotChange.afterState }
      : baseSpec;

    const clauses = [];
    if (sceneSpec?.ambientBase && (!effectiveSpec || effectiveSpec.mode === 'inherit_scene')) {
      clauses.push(cleanClause(sceneSpec.ambientBase));
      if (sceneSpec.baseExposure === 'low_key') {
        clauses.push('low-key exposure with deep shadow areas and restrained highlights');
      } else if (sceneSpec.baseExposure === 'high_key') {
        clauses.push('bright high-key exposure with open airy highlights');
      }
      return clauses.length ? 'Lighting: ' + clauses.join('; ') + '.' : '';
    }

    if (!effectiveSpec) return '';

    const keyPhrase = KEY_PHRASES[effectiveSpec.keyDirection] || '';
    const backSrc = resolveSourceDetail(resolved, effectiveSpec.backlight?.sourceId);
    if (effectiveSpec.backlight) {
      const tint = cleanClause(effectiveSpec.backlight.colorTint || backSrc?.colorTemp || '');
      const loc = cleanClause(backSrc?.positionInSet || '');
      const targetPhrase = {
        hair_and_shoulders: vocab.rimHair,
        silhouette_edge: vocab.rimEdge,
        rain_and_mist: vocab.rimRain,
      }[effectiveSpec.backlight.target] || vocab.rimEdge;
      const origin = [tint, loc && ('from ' + loc)].filter(Boolean).join(' ');
      clauses.push((origin ? 'backlit by ' + origin + ', casting ' : 'backlit with ') + targetPhrase);
    } else if (keyPhrase) {
      clauses.push(keyPhrase);
    }

    if (effectiveSpec.contrastLevel === 'high_contrast_low_key') {
      clauses.push('high-contrast low-key light and deep shadow');
    } else if (effectiveSpec.contrastLevel === 'silhouette_rim') {
      clauses.push('stark silhouette contrast held mainly by rim light');
    } else if (effectiveSpec.contrastLevel === 'sculpted_3to1') {
      clauses.push('sculpted directional contrast with distinct lit and shadowed planes');
    }

    if (hasPeople && visibleFace && effectiveSpec.faceExposure && effectiveSpec.faceExposure !== 'not_applicable') {
      if (effectiveSpec.faceExposure === 'front_in_shadow_rim_only') clauses.push(vocab.frontShadowRim);
      else if (effectiveSpec.faceExposure === 'side_shadow_half') clauses.push(vocab.sideShadow);
      else if (effectiveSpec.faceExposure === 'motivated_underlit') clauses.push(vocab.underlit);
      else if (effectiveSpec.faceExposure === 'even') clauses.push('open readable light across the face');
    }

    if (hasPeople && visibleEyes && effectiveSpec.eyeLight && !['not_applicable', 'natural'].includes(effectiveSpec.eyeLight.mode)) {
      const customDetail = cleanClause(effectiveSpec.eyeLight.detail || '');
      if (customDetail) {
        clauses.push(customDetail);
      } else {
        const eyePhrase = {
          pinpoint_catchlight: vocab.pinpointEye,
          screen_reflection: vocab.screenEye,
          window_reflection: vocab.windowEye,
          suppressed_threat: vocab.threatEye,
        }[effectiveSpec.eyeLight.mode];
        if (eyePhrase) clauses.push(eyePhrase);
      }
    }

    if (effectiveSpec.motivatedLightProp) {
      const glow = cleanClause(effectiveSpec.motivatedLightProp.glow);
      const targets = (effectiveSpec.motivatedLightProp.castOn || [])
        .filter(t => (t !== 'face' || visibleFace) && (t !== 'eyes' || visibleEyes));
      if (glow) {
        clauses.push(glow + (targets.length ? ' spilling onto the ' + targets.join(' and ') : ''));
      }
    }

    if (effectiveSpec.negativeSpaceDarkness && effectiveSpec.negativeSpaceDarkness !== 'none') {
      const zonePhrase = {
        look_direction: 'deep shadow mass occupying the negative space in the direction of gaze',
        behind_subject: 'deep shadow pooling behind the subject',
        enclosing_edges: 'darkness and deep shadow enclosing the outer frame edges around the subject',
      }[effectiveSpec.negativeSpaceDarkness];
      if (zonePhrase) clauses.push(zonePhrase);
    }

    if (effectiveSpec.backgroundFalloff === 'dark_suppressed') clauses.push(vocab.darkBg);
    else if (effectiveSpec.backgroundFalloff === 'void_isolation') clauses.push(vocab.voidBg);
    else if (effectiveSpec.backgroundFalloff === 'soft_dim') clauses.push('the background stays noticeably dimmer than the lit focal subject');

    if (effectiveSpec.inShotChange) {
      const stateText = phase === 'after' ? cleanClause(effectiveSpec.inShotChange.after) : cleanClause(effectiveSpec.inShotChange.before);
      if (stateText) clauses.push(stateText);
    }

    const body = [...new Set(clauses.filter(Boolean))].join('; ');
    return body ? 'Shot lighting: ' + body + '.' : '';
  }

  /**
   * Compact positive Lighting Lock for video prompts (H3, Flow, Seedance, Veo, Wan).
   * Returns empty string when no structured lighting is active (100% byte-stable for legacy boards!).
   * Uses checkContinuousPrompt-safe causal wording for `inShotChange` (avoids "transition from ... to ...").
   */
  function compileVideoLightingLock(resolved, options = {}) {
    if (!resolved || !resolved.structured) return '';
    const { hasCharacterSheets = false, visibleFace = true } = options;
    const spec = resolved.spec;
    const sceneSpec = resolved.sceneSpec;
    const parts = [];

    const needsLock = Boolean(
      resolved.sculpted ||
      resolved.isHighContrast ||
      (hasCharacterSheets && (spec || sceneSpec?.baseExposure === 'low_key'))
    );

    if (needsLock && !spec?.inShotChange) {
      const kept = [];
      if (spec?.backlight) kept.push('rear rim light');
      if (visibleFace && spec?.faceExposure === 'front_in_shadow_rim_only') kept.push('deep front-face shadow');
      else if (visibleFace && spec?.faceExposure === 'side_shadow_half') kept.push('sculpted side-face shadow');
      else if (visibleFace && spec?.faceExposure === 'motivated_underlit') kept.push('focused upward screen glow');
      else if (resolved.isHighContrast) kept.push('low-key shadow contrast');
      if (spec?.eyeLight && ['pinpoint_catchlight', 'screen_reflection', 'window_reflection'].includes(spec.eyeLight.mode) && visibleFace) {
        kept.push(spec.eyeLight.mode === 'screen_reflection' ? 'glowing screen reflection in the eyes' : 'small eye catchlight');
      }
      if (DARK_FALLOFFS.has(spec?.backgroundFalloff)) kept.push('dark suppressed background');
      if (kept.length) {
        parts.push('Lighting continuity: keep the opening ' + kept.join(', ') + ' consistent through the shot.');
      } else if (sceneSpec?.ambientBase) {
        parts.push('Lighting continuity: keep the opening lighting contrast consistent.');
      }
    }

    if (spec?.inShotChange) {
      const cue = cleanClause(spec.inShotChange.cue);
      const before = cleanClause(spec.inShotChange.before);
      const after = cleanClause(spec.inShotChange.after);
      if (cue && after) {
        parts.push(
          'Lighting beat: open with ' + (before || 'the initial lighting') +
          '; when ' + cue + ', the light shifts to ' + after + '.'
        );
      }
    }

    return parts.join(' ');
  }

  /** Explicit sheet-lighting decoupling clause for character references (only when structured lighting requires it). */
  function sheetDecouplingClause(resolved, panelKind = 'face') {
    if (!resolved || !resolved.requiresSheetDecoupling) return '';
    if (panelKind === 'face') {
      return 'Use strictly for facial identity and hair; replace its flat even studio lighting and neutral grey backdrop with this shot\'s directional light and shadows.';
    }
    return 'Use for build and silhouette only; relight skin and fabrics under this shot\'s directional light and shadows.';
  }

  /** Place panel exposure override clause when structured lighting departs from flat room brightness. */
  function placeExposureClause(resolved, placeLabel) {
    if (!placeLabel || !resolved || !resolved.structured) return '';
    const overridesExposure = Boolean(
      resolved.ownLight ||
      DARK_FALLOFFS.has(resolved.spec?.backgroundFalloff) ||
      resolved.sceneSpec?.baseExposure === 'low_key'
    );
    if (!overridesExposure) return '';
    return `Take architecture, textures and base surface colours from ${placeLabel}, overriding its baseline room exposure with this shot's directional lighting and background falloff.`;
  }

  /** Parse rough linear RGB tint from English colorTemp / colorTint string (deterministic). */
  function parseColorRgb(words, fallback) {
    const s = text(words).toLowerCase();
    if (!s) return fallback;
    if (/\b(cyan|teal|aqua)\b/.test(s) && /\b(amber|warm|orange|gold)\b/.test(s)) return [0.55, 0.78, 0.95];
    if (/\b(cyan|teal|blue|cold|cool|moon|screen|neon blue)\b/.test(s)) return [0.52, 0.74, 1.0];
    if (/\b(magenta|pink|purple|violet)\b/.test(s)) return [0.95, 0.45, 0.85];
    if (/\b(red|crimson|alarm)\b/.test(s)) return [1.0, 0.32, 0.28];
    if (/\b(green|emerald|fluorescent)\b/.test(s)) return [0.68, 0.95, 0.78];
    if (/\b(amber|tungsten|warm|orange|gold|candle|fire|sunset|sodium)\b/.test(s)) return [1.0, 0.72, 0.42];
    return fallback;
  }

  /**
   * Deterministic camera-relative 3D lighting rig for Blender (`location-blender.py` & `blender-bridge.ts`).
   * Azimuth convention (degrees around camera up from camera-to-subject axis):
   *   0 = from camera front, +60 = camera-left front, -60 = camera-right front,
   *   +145 = rear-left rim, -145 = rear-right rim, 180 = direct rear backlight.
   */
  function compileBlenderLightingRig(resolved, options = {}) {
    if (!resolved || !resolved.structured) return null;
    const phase = options.phase || 'start';
    const baseSpec = resolved.spec;
    const spec = baseSpec && phase === 'after' && baseSpec.inShotChange?.afterState
      ? { ...baseSpec, ...baseSpec.inShotChange.afterState }
      : baseSpec;
    const sceneSpec = resolved.sceneSpec;
    const contrast = spec?.contrastLevel || (sceneSpec?.baseExposure === 'low_key' ? 'high_contrast_low_key' : 'natural_soft');
    const face = spec?.faceExposure || (sceneSpec?.baseExposure === 'low_key' ? 'side_shadow_half' : 'even');
    const falloff = spec?.backgroundFalloff || (sceneSpec?.baseExposure === 'low_key' ? 'dark_suppressed' : 'match_subject');
    const keyDir = spec?.keyDirection || 'camera-left';

    const AZIMUTH = {
      'camera-left': { az: 58, el: 24, dist: 2.8, size: 1.2 },
      'camera-right': { az: -58, el: 24, dist: 2.8, size: 1.2 },
      'window-side': { az: 78, el: 18, dist: 3.4, size: 1.8 },
      'top-practical': { az: 0, el: 78, dist: 2.2, size: 0.7 },
      'rear-left-rim': { az: 145, el: 22, dist: 2.6, size: 0.9 },
      'rear-right-rim': { az: -145, el: 22, dist: 2.6, size: 0.9 },
      'rear-backlight': { az: 175, el: 20, dist: 2.8, size: 1.1 },
      'under-screen': { az: 0, el: -32, dist: 0.65, size: 0.25 },
      'ambient-diffused': { az: 20, el: 35, dist: 3.6, size: 3.2 },
    };
    const keyGeom = AZIMUTH[keyDir] || AZIMUTH['camera-left'];

    const KEY_ENERGY = {
      flat_neutral: 160,
      natural_soft: 220,
      sculpted_3to1: 280,
      high_contrast_low_key: 340,
      silhouette_rim: 420,
    };
    const FILL_ENERGY = {
      even: 140,
      side_shadow_half: 28,
      front_in_shadow_rim_only: 10,
      motivated_underlit: 12,
      not_applicable: 30,
    };
    const WORLD_STRENGTH = {
      match_subject: 0.42,
      soft_dim: 0.20,
      dark_suppressed: 0.05,
      void_isolation: 0.012,
    };
    const EXPOSURE_EV = {
      flat_neutral: 0.1,
      natural_soft: 0.0,
      sculpted_3to1: -0.35,
      high_contrast_low_key: -0.85,
      silhouette_rim: -1.15,
    };

    const sources = Array.isArray(sceneSpec?.motivatedSources) ? sceneSpec.motivatedSources : [];
    const backSource = spec?.backlight?.sourceId ? sources.find(s => s && s.id === spec.backlight.sourceId) : undefined;
    const primarySource = sources[0];

    const keyColor = parseColorRgb(primarySource?.colorTemp, [1.0, 0.96, 0.92]);
    const keyRig = {
      name: 'ShotKeyLight',
      direction: keyDir,
      azimuthDeg: keyGeom.az,
      elevationDeg: keyGeom.el,
      distanceM: keyGeom.dist,
      sizeM: keyGeom.size,
      energy: face === 'front_in_shadow_rim_only' && spec?.backlight ? 24 : (KEY_ENERGY[contrast] ?? 220),
      colorRgb: keyColor,
      ...(Array.isArray(primarySource?.worldPosition) && primarySource.worldPosition.length === 3 && keyDir === 'window-side'
        ? { worldPosition: primarySource.worldPosition } : {}),
    };

    let rimRig = null;
    if (spec?.backlight || ['rear-left-rim', 'rear-right-rim', 'rear-backlight'].includes(keyDir)) {
      const rimAz = keyDir === 'rear-left-rim' ? 145 : keyDir === 'rear-right-rim' ? -145 : 172;
      rimRig = {
        name: 'ShotRimLight',
        sourceId: spec?.backlight?.sourceId || null,
        target: spec?.backlight?.target || 'hair_and_shoulders',
        azimuthDeg: rimAz,
        elevationDeg: 22,
        distanceM: 2.5,
        sizeM: 0.9,
        energy: contrast === 'silhouette_rim' ? 460 : 340,
        colorRgb: parseColorRgb(spec?.backlight?.colorTint || backSource?.colorTemp, [0.68, 0.84, 1.0]),
        ...(Array.isArray(backSource?.worldPosition) && backSource.worldPosition.length === 3
          ? { worldPosition: backSource.worldPosition } : {}),
      };
    }

    const fillRig = {
      name: 'ShotFillLight',
      azimuthDeg: keyGeom.az >= 0 ? -42 : 42,
      elevationDeg: 14,
      distanceM: 3.2,
      sizeM: 2.2,
      energy: FILL_ENERGY[face] ?? 40,
      colorRgb: [0.76, 0.84, 0.96],
    };

    const propGlowRig = spec?.motivatedLightProp ? {
      name: 'ShotPropGlow',
      propId: spec.motivatedLightProp.propId,
      castOn: spec.motivatedLightProp.castOn,
      azimuthDeg: 0,
      elevationDeg: -30,
      distanceM: 0.55,
      sizeM: 0.2,
      energy: 35,
      colorRgb: parseColorRgb(spec.motivatedLightProp.glow, [0.62, 0.82, 1.0]),
    } : null;

    return {
      version: 1,
      phase,
      mode: spec?.mode || 'inherit_scene',
      contrastLevel: contrast,
      faceExposure: face,
      backgroundFalloff: falloff,
      key: keyRig,
      rim: rimRig,
      fill: fillRig,
      propGlow: propGlowRig,
      worldStrength: WORLD_STRENGTH[falloff] ?? 0.25,
      worldColorRgb: DARK_FALLOFFS.has(falloff) ? [0.05, 0.07, 0.11] : [0.22, 0.26, 0.32],
      exposure: EXPOSURE_EV[contrast] ?? 0.0,
    };
  }

  /** Compact human-readable summary for review page badges and scene_camera_review packets. */
  function summarizeLighting(resolved) {
    if (!resolved) return '';
    if (!resolved.structured) return resolved.legacyText || resolved.sceneLegacyText || '';
    const spec = resolved.spec;
    if (!spec) {
      const base = resolved.sceneSpec;
      if (!base) return '';
      const tags = [base.baseExposure, base.arc && ('arc:' + base.arc)].filter(Boolean).join(' · ');
      return tags ? `${base.ambientBase} (${tags})` : base.ambientBase;
    }
    const bits = [
      spec.keyDirection,
      spec.contrastLevel,
      spec.faceExposure !== 'not_applicable' && ('face:' + spec.faceExposure),
      spec.backlight && ('rim:' + spec.backlight.target),
      spec.eyeLight && !['natural', 'not_applicable'].includes(spec.eyeLight.mode) && ('eye:' + spec.eyeLight.mode),
      spec.backgroundFalloff !== 'match_subject' && ('bg:' + spec.backgroundFalloff),
      resolved.source === 'carry' && 'carried',
    ].filter(Boolean);
    return bits.join(' · ');
  }

  /** Compact comparable snapshot stored under `diagnostics.lighting` (v1 camera-review safe!). */
  function lightingSnapshot(resolved) {
    if (!resolved || resolved.source === 'none') return undefined;
    if (!resolved.structured) {
      const words = resolved.legacyText || resolved.sceneLegacyText;
      return words ? { source: resolved.source, text: words } : undefined;
    }
    const spec = resolved.spec;
    const sceneSpec = resolved.sceneSpec;
    return {
      source: resolved.source,
      mode: spec?.mode || 'inherit_scene',
      ...(spec?.keyDirection ? { keyDirection: spec.keyDirection } : {}),
      contrastLevel: spec?.contrastLevel || (sceneSpec?.baseExposure === 'low_key' ? 'high_contrast_low_key' : 'natural_soft'),
      ...(spec?.faceExposure ? { faceExposure: spec.faceExposure } : {}),
      ...(spec?.backlight ? { backlightTarget: spec.backlight.target } : {}),
      ...(spec?.eyeLight?.mode ? { eyeLightMode: spec.eyeLight.mode } : {}),
      ...(spec?.backgroundFalloff ? { backgroundFalloff: spec.backgroundFalloff } : {}),
      ...(spec?.motivatedLightProp?.propId ? { propGlowId: spec.motivatedLightProp.propId } : {}),
      ...(spec?.negativeSpaceDarkness ? { negativeSpaceDarkness: spec.negativeSpaceDarkness } : {}),
      sculpted: resolved.sculpted,
    };
  }

  /** Compare two effective lighting snapshots and report advisory flattening regressions. */
  function compareLightingSnapshots(before, after) {
    if (!before || !after) return { changes: [], regressions: [] };
    const changes = [];
    const regressions = [];
    for (const key of ['mode', 'keyDirection', 'contrastLevel', 'faceExposure', 'backlightTarget', 'eyeLightMode', 'backgroundFalloff', 'propGlowId', 'negativeSpaceDarkness', 'text']) {
      if ((before[key] || undefined) !== (after[key] || undefined)) {
        changes.push(`${key}: ${before[key] ?? 'unset'} -> ${after[key] ?? 'unset'}`);
      }
    }
    const beforeRank = CONTRAST_LEVELS.indexOf(before.contrastLevel);
    const afterRank = CONTRAST_LEVELS.indexOf(after.contrastLevel);
    if (before.sculpted && !after.sculpted) {
      regressions.push(`lighting flattened (${before.contrastLevel || before.faceExposure || 'sculpted'} -> ${after.contrastLevel || after.mode || 'flat'})`);
    } else if (beforeRank >= 2 && afterRank >= 0 && afterRank < 2) {
      regressions.push(`contrast flattened (${before.contrastLevel} -> ${after.contrastLevel})`);
    }
    if (EXPRESSIVE_FACES.has(before.faceExposure) && after.faceExposure === 'even') {
      regressions.push(`face exposure flattened (${before.faceExposure} -> even)`);
    }
    if (EXPRESSIVE_EYES.has(before.eyeLightMode) && (!after.eyeLightMode || after.eyeLightMode === 'natural')) {
      regressions.push(`eye light flattened (${before.eyeLightMode} -> ${after.eyeLightMode ?? 'natural'})`);
    }
    if (DARK_FALLOFFS.has(before.backgroundFalloff) && after.backgroundFalloff === 'match_subject') {
      regressions.push(`background falloff flattened (${before.backgroundFalloff} -> match_subject)`);
    }
    return { changes, regressions };
  }

  const api = {
    MODES, KEY_DIRECTIONS, CONTRAST_LEVELS, FACE_EXPOSURES, BACKLIGHT_TARGETS,
    EYE_LIGHT_MODES, BACKGROUND_FALLOFFS, DARKNESS_ZONES, SOURCE_KINDS,
    LIGHTING_ARCS, BASE_EXPOSURES, CAST_TARGETS,
    EXPRESSIVE_CONTRASTS, EXPRESSIVE_FACES, EXPRESSIVE_EYES, DARK_FALLOFFS,
    isAbstractLightingProse,
    physicalShotLighting,
    physicalSceneLightingSpec,
    hasStructuredLighting,
    resolveSceneLighting,
    resolveShotLighting,
    guideLightingPhase,
    compileImageLighting,
    compileVideoLightingLock,
    sheetDecouplingClause,
    placeExposureClause,
    compileBlenderLightingRig,
    summarizeLighting,
    lightingSnapshot,
    compareLightingSnapshots,
  };

  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LIGHTING_CONTRACT = api;
})(typeof window === 'object' ? window : globalThis);
