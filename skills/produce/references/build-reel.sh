#!/usr/bin/env bash
# make-reels feature build pipeline v3 — reels-native (L0~L5)
#   Keeps the v2 audio machine (zero drift: audio-driven + frame ceiling + sample-exact padding)
#   and extends the video side: sentence-boundary detection → reveal crossfade chain → Ken Burns
#   → ASS subtitles → b-roll windows.
#
# Usage: build-reel.sh <workdir>
#   <workdir>/cards.tsv : idx <TAB> narration-audio-path <TAB> target-rate(chars/sec) <TAB> zoom(in|out|auto|none|punch|hold) [<TAB> opts]
#                         target-rate stays a required column for compatibility; assembly always
#                         preserves narration at 1.0x, regardless of target rate or legacy tempo bounds.
#                         in/out/auto zoom over the whole card by the card's span: span= when written,
#                         else KB_RATE × card seconds capped at KB_ZMAX (the baked text stays in the zone).
#                         zoom=none skips Ken Burns — for footage that already moves, like filmed clips.
#                         Warned on a still card (every segment visual an image): a still sitting frozen under
#                         the voice is reported with ⚠ and the build continues (camera direction is guidance,
#                         owner 2026-10-16; a planned motionIntent intentional_still is named in the line).
#                         zoom=punch lands ZOOM_SPAN (3.5%) inside the first PUNCH_D seconds (ease-out), then
#                         keeps creeping to the card's span — the cover-card move (the hook contract wants
#                         movement inside 0–3s, and nothing sits frozen after the hit).
#                         zoom=hold keeps a fixed scale with no zoom motion — the base for drift=1
#                         (pure handheld) or a pan= travel. A bare hold draws the same warning on a still card.
#                         All zoom/pan motion is eased (smoothstep) — KB_EASE=linear restores the old ramp.
#                         Column 5 opts is "k=v,k=v" (optional — 4-column files run unchanged today):
#                           sync=1        a card whose audio is one body with the picture (live voice
#                                         of a user-filmed clip). Pre-roll, post-roll and minimum
#                                         duration 0, no silence trim or tempo correction — cutting
#                                         desyncs mouth and sound. Only normalization (loudnorm) runs
#                                         (skipped too for a silent clip). Pass the wav extracted from
#                                         the clip as-is — card duration = that audio's duration.
#                           subs=<tsv>    subtitles for this card from a file: start<TAB>end<TAB>sentence,
#                                         times in seconds from card start. For subtitles that skip
#                                         speech-boundary detection (transcripts). Combined with the
#                                         subtitle-display column of segs.tsv, both appear
#                           subs-mode=replace replaces automatic cues with checked sentence TSV rows;
#                                             append (default) retains automatic + file cues.
#                           pan=<dir>[:z] Ken Burns as a travel instead of a centre zoom — l2r|r2l|u2d|d2u
#                                         plus diagonals tl2br|br2tl|tr2bl|bl2tr. z is the scale (default
#                                         1.12, clamped to KB_ZOOM_MIN~KB_ZOOM_MAX). Travel = W(z-1)
#                                         horizontal / H(z-1) vertical — ~130px at z=1.12 on either
#                                         canvas, so portrait works too. Column 4 in/out adds a ZOOM_SPAN
#                                         zoom drift on top of the travel (the classic Ken Burns pan+zoom);
#                                         auto keeps the scale fixed while travelling.
#                           focus=fx:fy   zoom towards this point instead of the centre — normalized 0..1
#                                         canvas coordinates (0.5,0.5 = centre = today's behavior). The far
#                                         side of the frame shifts up to 2x the centre-zoom case, so use it
#                                         on cards whose text is centred or absent (safe-zone note in
#                                         pipeline.md). Ignored while pan= is set — the pan owns the path.
#                           drift=1       handheld drift — two non-integer-ratio sines per axis wobble the
#                                         window a few output pixels. Composes with in/out/punch (adds a
#                                         DRIFT_Z base scale for travel margin) or hold (pure handheld).
#                                         The micro-shake register: presence, unease, cutting the AI look
#                           span=<0..1.5> this card's zoom span, replacing the global ZOOM_SPAN — 0.4 means
#                                         the window grows (or shrinks) 40% over the card. Applies to in/out,
#                                         punch and the pan zoom drift; unused on hold/none (same as focus=).
#                                         Past base+span > ZOOM_BASE/canvas (base: pan z / drift 1.04 / else 1)
#                                         the source upscales — the build warns; raise ZOOM_BASE to match.
#                           ease=<mode>   this card's easing, replacing the global KB_EASE — smooth (default,
#                                         eased both ends) | linear | in (accelerating: starts unnoticed,
#                                         fastest at the cut point — action/CTA cards, cut away at the peak).
#                                         punch keeps its own ease-out ramp and ignores ease=.
#                           enter / exit: optional source mirrors; the edit compiler rejects
#                                         contradictions and writes cards.resolved.tsv.
#                           join / handle / in / pre / post: compiled from scenes.js edit.
#                                         Use edit-plan.json to inspect the planned timeline.
#   Moving transitions use the outgoing source's next unseen frames. No tail-frame PNGs.
#   See cinematic-edit.md for source handles, sync restrictions and boundary playback review.
#   <workdir>/segs.tsv  : idx <TAB> seg(0..) <TAB> visual-path <TAB> TTS-script-sentence <TAB> subtitle-display-sentence
#                         visual = reveal-state PNG (reel-template ?reveal=k capture) or .mp4 (fullscreen b-roll)
#                         Listing several with '|' splits the sentence's speech window evenly and they
#                         appear stepwise — a card with more bullets than sentences must be split this way
#                         Or "video.mp4::overlay.png" — a live-voice scene and its alpha capture, which
#                         carries no lettering (nothing is typed over a moving picture). Segs that
#                         continue the same video start earlier by the xfade offset via -ss so playback
#                         carries across the transition (no video jump at the cut).
#                         Prefixing a path with "@" starts each reveal group at its source in-point.
#                         Every video must cover its visible window; no loops or freeze padding.
#                         TTS-script = for char count/proportional fallback (Korean phonetic spelling) /
#                         subtitle-display = for the screen (numbers/units as written)
#   <workdir>/bgm.wav   : background music — the bed the episode opens on. Shorter than the
#                         feature is fine; it gets crossfaded onto itself, not butt-joined
#   <workdir>/bgm.tsv   : (optional) idx <TAB> audio-file — a music cue. idx is the card idx
#                         (0-based, the scenes.js array index — the same number sfx.tsv and
#                         chapters.tsv use). The bed changes to this file at that card and stays
#                         until the next row. A row for card 0 overrides bgm.wav as the opening bed;
#                         selected H3 takes with a music setting skip the implicit bed. Cue changes crossfade over BGM_CUE_XF
#   <workdir>/bgm-drops.tsv : (optional) idx <TAB> seg — mute music while the segment is visible.
#   <workdir>/sfx.tsv   : (optional, legacy) idx <TAB> seg <TAB> audio-file <TAB> bgm(on|off)
#                         Only the bgm flag is read.
#   <workdir>/outro.mp4 : (optional) shared outro — uses the final scene's exit when OUTRO=1 (the
#                         default) and the file is here (total length = feature + outro). OUTRO=0
#                         muxes the feature alone; OUTRO=1 with no file stops the build
#   <workdir>/fonts/    : (optional) subtitle fonts ttf/otf — libass can't read woff2
# SILENT=1 with OUTRO=0 builds a silent film; narration and any bgm.wav must be zero-valued,
# and no authored music/effect/ambience cues may be present.
# Output: <workdir>/reel.mp4 (clean master without subtitles — for platforms that take a separate subtitle file)
#         <workdir>/subs.srt (subtitle file handed to the publish tools as-is), subs.ass (optional sidecar)
#         <workdir>/cover.jpg, build-report.txt
#
# Sync principle (v3):
#   Audio is one file per card, same as v2 — the card duration is fixed by frame ceiling and the audio
#   padded to exactly FRAMES*(48000/FPS) samples → cumulative drift 0. Reveals are pure video-side
#   timing (xfade aligned to sentence boundaries) and never touch the audio — even a boundary off by
#   ±0.3s keeps drift at 0.
#   Sentence boundary = silencedetect finds the pauses between sentences (seg count - 1, longest first);
#   when short, fall back to char-count proportion.
#   xfade between cumulative reveal-state PNGs = the frame difference is only the new element, so only
#   the new element fades in, in place.
set -euo pipefail
export LC_ALL=en_US.UTF-8

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"   # grab before cd (path to reveal-timing.py)
WORKDIR=$(cd "${1:?usage: build-reel.sh <workdir>}" && pwd -P)
# Resolve the supplied board before changing directories.
STORYBOARD=$(node -e 'console.log(require("path").resolve(process.argv[1]))' "${2:-$WORKDIR/../storyboard}")
AUDIENCE_COMPARE=0
MUSIC_COMPARE=0
if [ "$#" -gt 2 ]; then
  [ "$#" -eq 8 ] && { [ "$3" = --audience-sfx ] || [ "$3" = --music ]; } && [ "$4" = compare ] && [ "$5" = --from-shot ] && [ "$7" = --to-shot ] || {
    echo "usage: build-reel.sh WORK BOARD [--music|--audience-sfx compare --from-shot ID --to-shot ID]" >&2; exit 1; }
  if [ "$3" = --music ]; then MUSIC_COMPARE=1; else AUDIENCE_COMPARE=1; fi
  FROM_SHOT="$6"; TO_SHOT="$8"
fi
[ -f "$STORYBOARD/scenes.js" ] || { echo "source storyboard/scenes.js is required; pass the storyboard directory as build-reel.sh argument 2" >&2; exit 1; }
node "$HERE/../../_shared/project-settings.js" require-ready "$STORYBOARD" "$(cd "$WORKDIR" && pwd -P)" >/dev/null
[ "${SILENT:-0}" != "1" ] || node "$HERE/silent-plan.js" "$STORYBOARD/scenes.js"
# JOINED=<receipt of a joined film>: join-cut-videos makes the picture and the sound of every card from the list in it, and the
# card loop only places them. Every check still runs. JOINED_ROWS and AC are this script's own, whatever the shell holds.
unset JOINED_ROWS AC
if [ -z "${JOINED:-}" ] && [ -d "$WORKDIR/joined" ]; then
  echo "$WORKDIR last built a joined film, and its card tables are that film's. Pass the receipt again (JOINED=...), or, to build from the board, remove $WORKDIR/joined and put cards.tsv.board and segs.tsv.board back" >&2; exit 1
fi
if [ -n "${JOINED:-}" ]; then
  if [ -f "$WORKDIR/format.env" ]; then . "$WORKDIR/format.env"; fi
  FPS=$(node "$HERE/../../join-cut-videos/references/join-takes.mjs" deliver "$JOINED" "$WORKDIR" "${W:-1080}x${H:-1920}" "$STORYBOARD")
  export FPS JOINED_ROWS="$WORKDIR/joined/rows.json"; AC=2
fi
node "$HERE/compose-speech.js" "$WORKDIR" "$STORYBOARD" >/dev/null
node "$HERE/prepare-source-audio.js" "$WORKDIR" "$STORYBOARD" >/dev/null
node "$HERE/verify-build-plan.js" "$WORKDIR" "$STORYBOARD"
# A normal board is <channel>/episodes/<topic>/storyboard. Proof fixtures may put storyboard/
# directly under their channel root, so fall back to the storyboard parent in that shape.
CHANNEL_DIR=$(node -e 'const p=require("path"), s=p.resolve(process.argv[1]), episode=p.dirname(s), episodes=p.dirname(episode); console.log(p.basename(episodes)==="episodes"?p.dirname(episodes):p.dirname(s))' "$STORYBOARD")
# Rebuild every compiler-owned sound manifest from the current scenes.js before sourcing mix
# values. Removing a field must remove its previous row instead of reviving stale audio.
node "$HERE/compile-sound-plan.js" "$STORYBOARD/scenes.js" "$WORKDIR" "$CHANNEL_DIR" | tee "$WORKDIR/sound-plan.out"
cd "$WORKDIR"
# The compiler's current ownership marker selects the mode, never an orphaned/edited file.
MUSIC_TIMELINE=$(node -e 'const fs=require("fs");const p="sound-plan.json";console.log(fs.existsSync(p)&&Object.hasOwn(JSON.parse(fs.readFileSync(p,"utf8")).files||{},"music-timeline.json")?1:0)')
IMPLICIT_BED=$(node "$HERE/h3-music-mix.js" bed "$MUSIC_TIMELINE")
AUDIENCE_PLAN=$(node -e 'const fs=require("fs"),p="sound-plan.json"; console.log(fs.existsSync(p) && Object.hasOwn(JSON.parse(fs.readFileSync(p)).files, "sfx-spans.json") ? 1 : 0)')
VIDEO_WARNINGS_APPROVED=$(node -e 'console.log(require(process.argv[1]).videoGate.continueWithWarnings ? 1 : 0)' "$PWD/build-plan-check.json")
# verify-build-plan.js writes production-preflight.json after the video warning/HITL check.
REUSED_VIDEO_SHOTS=$(node -e 'const p=require(process.argv[1]); console.log((p.reusedShots || []).join(" "))' "$PWD/production-preflight.json")

# Format preset — the `: "${VAR:=value}"` block written by format-resolve.js.
# It must be read **before** the inline defaults for precedence to hold: caller env → format.env → inline.
# Placed after, the ${VAR:-…} below sets the value first and format.env never wins.
# Without the file this is today's behavior — portrait episodes don't change when this line appears.
[ -f format.env ] && . ./format.env
# Optional storyboard-authored mix values. compile-sound-plan.js writes numeric assignments only.
# Boards without $mix have no sound.env and take the exact defaults below.
[ -f sound.env ] && . ./sound.env

FPS=${FPS:-30}
SPF=$((48000 / FPS))               # audio samples per frame
# Narration margins come from each compiled source edit (pre=0, post=0.12 by default).
MIN_DUR=${MIN_DUR:-0.0}            # optional explicit minimum; short cuts stay short by default
MAX_DUR=${MAX_DUR:-13.0}           # warn when exceeded (signal to shorten the script)
# Assembly preserves every card at 1.0x. Legacy ATEMPO_MIN/ATEMPO_MAX and target-rate
# settings have no effect. Speech-rate warnings ask for a new take or a script edit.
# The playback factor speedup.sh will apply after this build (produce §7.5). produce §1 appends the
# explicitly requested factor (otherwise 1.0) to .work/format.env, which both scripts source, so the build and the pass agree.
# Sourced above; the inline default matches speedup.sh's for a hand-run build with no format.env.
SPEED=${SPEED:-1.0}
node - "$HERE" "$SPEED" <<'JS'
const [here,speed]=process.argv.slice(2);
require(here+'/check-tts-quality.js').checkTempo(process.cwd(),speed);
JS
# Validate before deriving. A command substitution that exits non-zero takes the whole assignment
# down under `set -e`, so a guard placed after it never runs — the build would die with no reason.
awk -v f="$SPEED" 'BEGIN{exit !(f >= 0.5 && f <= 3.0)}' \
  || { echo "✗ SPEED $SPEED is outside 0.5~3.0 — the same range speedup.sh accepts" >&2; exit 1; }
# The ship gate measures [3.2, 6.2] chars/s on the **sped-up** subtitles, so on this timeline the
# band is that one divided by SPEED. Dividing only the top inverts it past 1.94; dividing both keeps
# it a band. Leaving it at 6.2 lets a card clear every writing check and then hard-block in §7.5.
RATE_LO=${RATE_LO:-$(awk -v f="$SPEED" 'BEGIN{printf "%.2f", 3.2 / f}')}
RATE_HI=${RATE_HI:-$(awk -v f="$SPEED" 'BEGIN{printf "%.2f", 6.2 / f}')}
BGM_SEP=${BGM_SEP:-10}             # LU the bed sits under the measured speech loudness (see bgm-scoring.md)
BGM_FRONT_SEP=${BGM_FRONT_SEP:-3}  # LU under the same reference for music in front: a sung or featured cue over shots without lines. Set by ear, not measured
BGM_SEP_MIN=${BGM_SEP_MIN:-4}      # review warning below this separation; never an execution gate
BGM_SEP_MAX=${BGM_SEP_MAX:-20}     # review warning when a timeline span rests further under the speech than this (our practice)
BGM_LOOP_XF=${BGM_LOOP_XF:-2.0}    # crossfade when a cue is shorter than its span
BGM_CUE_XF=${BGM_CUE_XF:-2.0}      # crossfade between two cues (bgm.tsv)
export BGM_LOOP_XF BGM_CUE_XF
DUCK_RELEASE=${DUCK_RELEASE:-250}  # sidechain release ms — guides put 200–500, 400–700 if it pumps (bgm-scoring.md §2)
DUCK_ATTACK=${DUCK_ATTACK:-20}     # sidechain attack ms
DUCK_THRESHOLD=${DUCK_THRESHOLD:-0.02}
DUCK_MIX=${DUCK_MIX:-1}
DUCK_LOOKAHEAD=${DUCK_LOOKAHEAD:-0}
DUCK_RATIO=${DUCK_RATIO:-8}        # sidechain ratio — measured ~16 LU of ducking on a TTS voice (bgm-scoring.md §2)
BGM_HOOK_LU=${BGM_HOOK_LU:-6}      # extra LU the bed sits under BGM_SEP during card 0 — the hook opens over a quieter bed
BGM_HOOK_R=${BGM_HOOK_R:-2.0}      # ramp back to the resting level, starting at card 1. 0 = no hook attenuation
BGM_EQ=${BGM_EQ:-0}                # dB scooped out of the bed at 250 Hz and 2.5 kHz to clear the voice — 0 = off (craft, A/B it)
SFX_SEP=${SFX_SEP:-6}              # fallback LU separation for audience effects
AMB_SEP=${AMB_SEP:-15}             # LU the room-tone bed sits under the speech (amb.tsv) — the JAES figure for ambience under commentary
BGM_GATE_R=${BGM_GATE_R:-0.30}     # ramp around BGM-gated spans — a hard cut sounds chopped
BGM_FADE_OUT=${BGM_FADE_OUT:-2.2}  # final music/ambience fade before the feature ends
FINAL_LUFS=${FINAL_LUFS:--14}      # project delivery target; YouTube does not publish a numeric upload target
FINAL_TP=${FINAL_TP:--1.0}
FINAL_LRA=${FINAL_LRA:-11}
XFADE=${XFADE:-0.6}                # feature↔outro transition length
SCENE_FADE=${SCENE_FADE:-0.30}     # dip half-length — the black/white a card fades through (cards.tsv enter=/exit=).
                                   # 0.6s through the colour, the outro seam's length (XFADE). Was 0.12: four
                                   # frames down, one black, four up — a blink nobody read as a fade (ep209 measured)
# Moving join durations come from edit.transitionSeconds in the compiled plan.
WHIP_BLUR=${WHIP_BLUR:-40}         # whip smear radius in px, along the travel axis only (avgblur)
ZOOM_THRU=${ZOOM_THRU:-0.55}       # how far the carried frame grows on a zoom (1.0 → 1.55). Past ~0.8 the frame's own texture reads as a second picture
REVEAL_D=${REVEAL_D:-0.35}         # max reveal fade length (shrinks to fit a shorter pause)
REVEAL_GAP=${REVEAL_GAP:-0.05}     # finish appearing this long before the next sentence starts
REVEAL_LEAD=${REVEAL_LEAD:-0.30}   # fallback lead — used only when no pause was found (char-count proportion)
SIL_DB=${SIL_DB:--37}              # sentence-boundary silence threshold (dB)
SIL_MIN=${SIL_MIN:-0.16}           # sentence-boundary minimum silence length (s)
ZOOM_SPAN=${ZOOM_SPAN:-0.035}      # floor of the still zoom span, and the punch's landing size (3.5%)
ZOOM_SPAN=$(awk -v v="$ZOOM_SPAN" 'BEGIN{printf "%.3f", v}')   # %.3f normalized so span= report-tag compares stay exact
KB_RATE=${KB_RATE:-0.04}           # default still zoom per second when no span= is written — the observe row of
                                   #   the ladder (1eabc4fb:docs/research/2026-08-26-still-photo-camera-motion: the explain
                                   #   cut ran 4%/s; our old 3.5% per card was ten times slower, and read as a photo)
KB_ZMAX=${KB_ZMAX:-1.075}          # cap on the default's total scale. Text is baked into a still card, so a centre
                                   #   zoom pushes every edge of the text zone outward, and the cap is the tightest of
                                   #   the three. Portrait, zone y 190~1350 · x 176~904, canvas centre 960:
                                   #     bottom  390*z+960 <= 1380 (the reserved platform UI margin, line 1201) -> z <= 1.0769
                                   #     top     -770*z+960 = 132 at 1.075, still under the phone's status bar
                                   #     side    the 640px hero stat ends at x 884, inside the 890 action-bar icons
                                   #   The bottom edge is what binds. Landscape has its zone bottom (y 795) sitting on
                                   #   the worst-case subtitle top, so any z past 1 crosses it — that was already true
                                   #   at the old 3.5% and this cap does not change the shape of it (formats.js has no
                                   #   per-format zoom mirror). A span= written from the storyboard ladder is deliberate
                                   #   and is not capped here.
W=${W:-1080}                       # canvas width — the format decides
H=${H:-1920}                       # canvas height
ZOOM_BASE=${ZOOM_BASE:-1620x2880}  # Ken Burns source resolution (1.5x the canvas)
ZB=${ZOOM_BASE/x/:}                # ffmpeg scale= uses colon notation, so convert once
SUB=${SUB:-0}                      # opt-in sidecar files only; no subtitle overlay
BURN=0                             # user directive: never burn captions into video
SUB_FONT=${SUB_FONT:-Pretendard}   # fontconfig fallback when fonts/ has no ttf
OUTRO_ASSET=${OUTRO_ASSET:-outro.mp4}   # outro to join — a different file per format
OUTRO=${OUTRO:-1}                  # 1=join the outro (default), 0=the channel's shortform_outro is off
# profile.md spells the choice `on`/`off`; the flag is the number. Anything else would fall to
# the off path and drop the outro without saying so.
case "$OUTRO" in 0|1) ;; *) echo "✗ OUTRO=$OUTRO — the flag is 1 or 0, not profile.md's shortform_outro on/off wording" >&2; exit 1;; esac
STRICT_DIM=${STRICT_DIM:-0}        # 1=exit 1 on asset dimension mismatch, 0=one warning line
URL_FMT=${URL_FMT:-}               # format parameter appended to capture URLs (empty for portrait)
SUB_SIZE=${SUB_SIZE:-58}           # ASS Fontsize
SUB_ML=${SUB_ML:-250}              # subtitle left margin
SUB_MR=${SUB_MR:-250}              # subtitle right margin
SUB_MV=${SUB_MV:-380}              # subtitle bottom margin (band y≈1380)
SUB_OUT=${SUB_OUT:-5}              # outline thickness
SUB_SHA=${SUB_SHA:-1.7}            # shadow
SUB_MODE=${SUB_MODE:-sentence}     # sentence | word | phrase — word burns one 어절 at a time, phrase one line of 3~6 어절 (the SRT keeps whole sentences)
SUB_WORD_SIZE=${SUB_WORD_SIZE:-84} # word-mode Fontsize — Pretendard draws a Hangul glyph at ~0.71× this, so 84 ≈ the 61px word the reference short runs
SUB_WORD_MV=${SUB_WORD_MV:-640}    # word-mode bottom margin — the word sits on the 65% line (y≈1248), not the 72% band
SUB_WORD_MIN=${SUB_WORD_MIN:-0.28} # a word cue shorter than this is glued to the next word
SUB_PHRASE_MAX=${SUB_PHRASE_MAX:-12}   # phrase-mode characters per line (spaces dropped) — the reference history short's 3~6 어절 line; 12 Hangul at 92px (~62px advance) plus spaces stays inside the 952px phrase width below
SUB_PHRASE_SIZE=${SUB_PHRASE_SIZE:-92} # phrase-mode Fontsize — Pretendard draws Hangul at ~0.71×, so 92 ≈ the 66px glyph measured on the reference
SUB_PHRASE_MV=${SUB_PHRASE_MV:-680}    # phrase-mode bottom margin — the line's centre sits on the 63% line (y≈1210), above the word-mode 65%
SUB_PHRASE_OUT=${SUB_PHRASE_OUT:-4}    # phrase-mode outline — 5 reads heavy at 92; the reference's edge is thin
SUB_PHRASE_ML=${SUB_PHRASE_ML:-64}     # phrase-mode side margins — the Sub style's 250/250 leaves 580px, which wraps a 12-character 92px line into two (measured with libass)
SUB_PHRASE_MR=${SUB_PHRASE_MR:-64}
SUB_ACCENT=${SUB_ACCENT:-}             # word/phrase mode: RRGGBB hex — a year (1592년 · 16세기) and every SUB_ACCENT_WORDS name take this colour, the rest of the line stays white (history-short grammar); empty = off
SUB_ACCENT_WORDS=${SUB_ACCENT_WORDS:-} # space-separated names to colour with SUB_ACCENT ("이순신 원균")
case "$SUB_MODE" in
  word)   WSTYLE=Word;   PHRASE_ARG="" ;;
  phrase) WSTYLE=Phrase; PHRASE_ARG="--phrase $SUB_PHRASE_MAX" ;;
  *)      WSTYLE=Sub;    PHRASE_ARG="" ;;
esac
QWEN3_ASR_BIN=${QWEN3_ASR_BIN:-$HOME/.local/bin/mlx-qwen3-asr}   # word mode: forced aligner for real word times (falls back to proportion when absent)
KB_ZOOM_MIN=${KB_ZOOM_MIN:-1.06}   # pan base scale floor (cards.tsv pan= option)
KB_ZOOM_MAX=${KB_ZOOM_MAX:-1.35}   # pan base scale ceiling — travel = W(z-1)
PAN_Z=${PAN_Z:-1.12}               # when pan= gives no scale
KB_EASE=${KB_EASE:-smooth}         # smooth=smoothstep easing on zoom/pan | linear=the pre-easing ramp
PUNCH_D=${PUNCH_D:-0.4}            # zoom=punch rise time (s) — the zoom lands, then holds
DRIFT_Z=${DRIFT_Z:-1.04}           # drift=1 base scale — the travel margin the wobble moves inside
DRIFT_AMP=${DRIFT_AMP:-8}          # drift amplitude in ZOOM_BASE source px (~5.5 output px at 1.5x)
DRIFT_F1=${DRIFT_F1:-0.4}          # drift sine frequencies (Hz) — non-integer ratio so the path
DRIFT_F2=${DRIFT_F2:-1.1}          #   never visibly repeats inside a 13s card

rm -rf work && mkdir -p work
# Delete the old build's subtitles and burned-in copy first — rebuilding with SUB=0 while the
# previous subs.srt survives publishes mistimed subtitles (publish copies on file existence alone)
rm -f subs.srt subs.ass reel-sub.mp4
REPORT=build-report.txt
: > "$REPORT"
WARN=0
# §3.5 runs the forced aligner in the background; if the build dies between §3.5 and §8 the
# aligner would otherwise finish on its own and drop a stale json into the next build's work/.
ALIGN_PID=""
trap '[ -n "${ALIGN_PID:-}" ] && kill "$ALIGN_PID" 2>/dev/null' EXIT
say() { echo "$1"; echo "$1" >> "$REPORT"; }
f2() { awk -v v="$1" 'BEGIN{printf "%.2f", v}'; }
asstime() { awk -v t="$1" 'BEGIN{if(t<0)t=0; h=int(t/3600); m=int((t-h*3600)/60); s=t-h*3600-m*60; printf "%d:%02d:%05.2f", h, m, s}'; }
# SRT is hh:mm:ss,mmm — digits and separator differ from ASS (h:mm:ss.cc), so print both from the same source instead of converting
srttime() { awk -v t="$1" 'BEGIN{if(t<0)t=0; h=int(t/3600); m=int((t-h*3600)/60); s=t-h*3600-m*60; printf "%02d:%02d:%06.3f", h, m, s}' | tr '.' ','; }
autotimes() { node "$HERE/subtitle-clock.js" "$TOTF" "$FRAMES" "$FPS" "$(srttime "$1")" "$(srttime "$2")" "$(asstime "$1")" "$(asstime "$2")"; }

[ -f cards.tsv ] || { echo "cards.tsv missing"; exit 1; }
[ -f segs.tsv ] || { echo "segs.tsv missing"; exit 1; }
[ "${SILENT:-0}" = "1" ] || [ "$MUSIC_TIMELINE" = "1" ] || [ "$IMPLICIT_BED" = silent ] || [ -f bgm.wav ] || { echo "bgm.wav missing"; exit 1; }

say "── make-reels build v3 ($(basename "$WORKDIR"))"
# The sound compiler's warnings — a scene with no music decision, a cue file with no generation
# receipt in this episode — belong in the report, not only on the console.
while IFS= read -r L; do say "⚠ $L"; WARN=1; done < <(node -e 'const fs=require("fs");const line=fs.readFileSync("sound-plan.out","utf8").trim().split("\n").pop();for(const w of JSON.parse(line||"{}").warnings||[])console.log(w)')
# Its notes state a decision, such as a film scored dry on purpose. They are not warnings.
while IFS= read -r L; do say "── $L"; done < <(node -e 'const fs=require("fs");const line=fs.readFileSync("sound-plan.out","utf8").trim().split("\n").pop();for(const w of JSON.parse(line||"{}").notes||[])console.log(w)')

# Total reveal-state count per card — capture-reveals.sh records it while capturing. When present,
# the build also checks "was the last state actually used" (a defect filenames alone can't show).
# Without it only the skipped-state check runs.
RTOTAL=""
for C in cards/reveals.tsv reveals.tsv; do [ -f "$C" ] && { RTOTAL="$C"; break; }; done
[ -n "$RTOTAL" ] || say "· no reveals.tsv — state completeness runs the skipped-state check only (capture with capture-reveals.sh)"

# ── 0.5) Canvas probe + asset dimension precheck
#   Today both accidents blow up in §12, i.e. after the TTS/image/video budget is spent.
#   Catch them here within 3 seconds. Silent on pass — the gate speaks only on violation.

# Probe: the CSS canvas didn't follow the window. frame.html?probe=1 paints the whole canvas
# #FF00FF, so all four corner pixels must be magenta.
# **Only probe the frame.html this run created** — frame.html is a frozen per-episode copy, so an
# archived one doesn't know the probe parameter and draws scene 0 as usual. Probing unconditionally
# kills an old-episode rebuild before the first ffmpeg.
probe_canvas() {
  local html=$1 png=work/probe.png corner ok=1
  grep -q 'probe' "$html" 2>/dev/null || return 0
  # Pass the window size **explicitly** — capture-frames.sh is a child process and the `${W:-1080}`
  # above isn't exported, so it doesn't carry over. Without it a landscape build captures in a
  # 1080x1920 window and reads the corner at (1919,1079), aiming outside the PNG — a fake failure
  # that exits 1 on a healthy canvas.
  # The format parameter goes along too. The canvas size hangs on the template's .wide class.
  env CAP_W="$W" CAP_H="$H" "$HERE/capture-frames.sh" \
    "file://$PWD/$html?probe=1${URL_FMT:+&format=$URL_FMT}" "$png" 0 >/dev/null 2>&1 || {
    say "✗ canvas probe capture failed — $html"; exit 1; }
  for corner in "0:0" "$((W-1)):0" "0:$((H-1))" "$((W-1)):$((H-1))"; do
    local x=${corner%%:*} y=${corner##*:}
    local hex
    hex=$(ffmpeg -v error -i "$png" -vf "crop=1:1:$x:$y,format=rgb24" -f rawvideo - 2>/dev/null | xxd -p)
    [ "$hex" = "ff00ff" ] || { say "✗ canvas probe: (${x},${y}) is #${hex} — not magenta"; ok=0; }
  done
  [ "$ok" = 1 ] || { say "  the CSS canvas didn't follow the ${W}x${H} window. Check --w/--h in the template's :root."; exit 1; }
}
[ -f frame.html ] && probe_canvas frame.html

# Asset precheck: strictness differs per asset — decided by how the filter graph consumes it.
#   joined asset (outro)     straight into concat → exact match. ffmpeg dies otherwise
#   overlay PNG (after ::)   overlay=0:0          → exact match. Misaligned means silently shifted
#   b-roll/background        scale=increase,crop  → orientation only. Any resolution accepted
# Requiring exact match on b-roll makes healthy episodes warn — 720x1280 b-roll exists in practice.
DIMBAD=0
DIMWARN=0
dim_of() {
  case "$1" in
    *.png|*.PNG) sips -g pixelWidth -g pixelHeight "$1" 2>/dev/null \
      | awk '/pixelWidth/{w=$2} /pixelHeight/{h=$2} END{printf "%sx%s", w, h}' ;;
    *) ffprobe -v error -select_streams v:0 -show_entries stream=width,height \
         -of csv=p=0:s=x "$1" 2>/dev/null ;;
  esac
}
assert_exact() {   # <path> <role>
  local got; got=$(dim_of "$1")
  [ -n "$got" ] || { say "⚠ $2 $1: couldn't read dimensions"; DIMBAD=1; return; }
  [ "$got" = "${W}x${H}" ] || {
    say "⚠ $2 $1 is ${got} — must exactly match the ${W}x${H} canvas"; DIMBAD=1; }
}
assert_orient() {  # <path> <role> — orientation only
  local got w h; got=$(dim_of "$1")
  [ -n "$got" ] || { say "⚠ $2 $1: couldn't read dimensions"; DIMBAD=1; return; }
  w=${got%%x*}; h=${got##*x}
  if [ "$W" -gt "$H" ]; then [ "$w" -gt "$h" ] || {
    say "⚠ $2 $1 is ${got} — portrait source on a landscape canvas. Center crop loses most of the frame"; DIMWARN=1; }
  else [ "$w" -lt "$h" ] || {
    say "⚠ $2 $1 is ${got} — landscape source on a portrait canvas. Center crop loses most of the frame"; DIMWARN=1; }
  fi
}

# Every outro branch below asks this one question — the channel's flag **and** the copied file.
# OUTRO=1 with nothing to join is a broken workdir, not an outro-off episode, and it stops here:
# left to fall through it prints the same "no outro" line as the deliberate case, which is the
# silent drop the 2026-08-19 gates were written for.
outro_on() { [ "$OUTRO" = 1 ] && [ -f "$OUTRO_ASSET" ]; }
if [ "$OUTRO" = 1 ]; then
  [ -f "$OUTRO_ASSET" ] || { say "✗ OUTRO=1 but $OUTRO_ASSET isn't in the workdir — copy it (produce §6), or set OUTRO=0 in format.env when the channel ships without one"; exit 1; }
  assert_exact "$OUTRO_ASSET" "outro"
fi
# segs.tsv column-3 parsing — the **same rules** as the build loop (| split · strip @ prefix · cut after ::).
# Written differently, the set the precheck sees diverges from the set the build reads.
while IFS=$'\t' read -r _ _ VIS _; do
  [ -z "${VIS:-}" ] && continue
  IFS='|' read -ra PARTS <<< "$VIS"
  for PART in "${PARTS[@]}"; do
    [ -z "$PART" ] && continue
    PBASE="$PART"; POVL=""
    case "$PBASE" in *::*) POVL="${PBASE#*::}"; PBASE="${PBASE%%::*}";; esac
    PBASE="${PBASE#@}"
    [ -n "$PBASE" ] && [ -f "$PBASE" ] && assert_orient "$PBASE" "visual"
    [ -n "$POVL" ] && [ -f "$POVL" ] && assert_exact "$POVL" "overlay"
  done
done < segs.tsv
if [ "$DIMBAD" = 1 ] || [ "$DIMWARN" = 1 ]; then
  if [ "$STRICT_DIM" = 1 ] && { [ "$DIMBAD" = 1 ] || [ "${VIDEO_WARNINGS_APPROVED:-0}" != 1 ]; }; then
    say "✗ asset dimension mismatch — STRICT_DIM=1, stopping before the first ffmpeg"; exit 1
  fi
  WARN=1
fi
# A still never sits frozen under the voice without a ⚠ line (owner directive 2026-09-03; guidance since 2026-10-16). A card whose every
# segment visual is an image is a still card, and it needs a camera move: in/out/auto/punch,
# a pan= travel, or hold+drift=1. zoom=none and a bare hold are for footage that already
# moves. Checked here, before the first ffmpeg, with the loop's column-3 parsing. The same
# pass writes stillcards.txt — the card list the KB_RATE default below applies to, so a
# filmed card with no span= keeps the ZOOM_SPAN floor instead of the still ladder's push.
: > stillcards.txt
# Cards whose scene plans an intentional still (motion-production.md) — the frozen-still warning names them.
# Guarded so a harness that runs this block without the board (set -u) keeps working; the list is then empty.
STILL_INTENT_CARDS=""
if [ -n "${STORYBOARD:-}" ] && [ -f "${STORYBOARD}/scenes.js" ]; then
  STILL_INTENT_CARDS=$(node -e '
const fs=require("fs"),{evaluateWindowScript}=require(process.argv[2]);
const win=evaluateWindowScript(fs.readFileSync(process.argv[1],"utf8"),{filename:process.argv[1]});
const still=x=>!!x&&x.type==="intentional_still";
console.log((win.SCENES||[]).flatMap((s,i)=>still(s.visual?.motionIntent)||still(s.shot?.render?.motionIntent)||(s.productionPlan?.cuts||[]).some(c=>still(c?.motionIntent))?[i]:[]).join(" "));
' "$STORYBOARD/scenes.js" "${HERE:-.}/../../_shared/scenes-vm.js" 2>/dev/null || true)
fi
while IFS=$'\t' read -r _CI _ _ _CZ _CO; do
  [ -z "${_CI:-}" ] && continue
  STILLCARD=1; SEENVIS=0
  while IFS=$'\t' read -r _ _ VIS _; do
    [ -z "${VIS:-}" ] && continue
    IFS='|' read -ra PARTS <<< "$VIS"
    for PART in "${PARTS[@]}"; do
      [ -z "$PART" ] && continue
      PBASE="${PART%%::*}"; PBASE="${PBASE#@}"
      SEENVIS=1
      case "$PBASE" in *.mp4|*.mov|*.m4v|*.webm|*.MP4|*.MOV|*.M4V|*.WEBM) STILLCARD=0 ;; esac
    done
  done < <(awk -F'\t' -v i="$_CI" '$1==i' segs.tsv)
  if [ "$SEENVIS" != 1 ] || [ "$STILLCARD" != 1 ]; then continue; fi
  echo "$_CI" >> stillcards.txt
  case "${_CZ:-auto}" in
    none) ;;
    hold) case ",${_CO:-}," in *,drift=1,*|*,pan=*) continue ;; esac ;;
    *) continue ;;
  esac
  case " $STILL_INTENT_CARDS " in *" $_CI "*) INTENT=" (planned motionIntent intentional_still)";; *) INTENT="";; esac
  say "⚠ card $_CI: a still card with zoom=${_CZ:-auto} sits frozen under the voice${INTENT} — camera direction is guidance (owner 2026-10-16); use in|out|auto|punch, pan=<dir>, or hold+drift=1 unless the still is planned (none and a bare hold are for footage that already moves)"
  WARN=1
done < cards.resolved.tsv

# Per-segment BGM gating (optional) — legacy sfx.tsv:
# idx <TAB> seg <TAB> audio-file <TAB> bgm(on|off) [<TAB> shot-offset-sec <TAB> separation-LU]
# Only the BGM flag is used. The audience cue plan owns the separate effects track.
: > work/music-drop-segments.tsv
[ -f bgm-drops.tsv ] && cat bgm-drops.tsv > work/music-drop-segments.tsv
if [ -f sfx.tsv ]; then
  awk -F'\t' 'BEGIN{OFS="\t"} $0 !~ /^#/ && $4=="off"{print $1,$2}' sfx.tsv >> work/music-drop-segments.tsv
  if awk -F'\t' '$0 !~ /^#/ && $3!=""{found=1} END{exit !found}' sfx.tsv; then
    say "· skipped legacy sfx.tsv audio rows; only audience cues play in post"
  fi
fi
AMBTSV=""; [ -f amb.tsv ] && AMBTSV=amb.tsv
SILTSV=""; [ -f silence.tsv ] && SILTSV=silence.tsv
# Chapter input (optional) — chapter-first-card-idx<TAB>ts-label. Absent = chapters.txt isn't created.
CHAPTSV=""; [ -f chapters.tsv ] && CHAPTSV=chapters.tsv
: > work/chapstart.tsv
: > work/bgmgate.list
: > work/music-gain.list

N=0
TOTF=0                              # cumulative frames (source of absolute subtitle times — holds because concat is sample-exact)
: > work/subs.body
: > work/subs.srtbody
SRTN=0                              # SRT cue number (from 1, file-wide running count)
: > work/order.txt

# Read via fd 3 — keeps ffmpeg inside the loop from eating stdin (trap inherited from v2)
# Column 5 (opts) is optional — read fills leftover variables with empty, so 4-column files run unchanged.
# The compiler reserves live outgoing handles from the following shot's transition.
PREVIDX=""; PREVEXIT=""

while IFS=$'\t' read -r -u 3 IDX SRC TARGET ZDIR OPTS; do
  [ -z "${IDX:-}" ] && continue
  N=$((N+1))

  # ── Card options (column 5) — sync / subs / pan / focus / drift / span / ease / enter / exit.
  #    An unknown key is a failure (silently ignored typos ship a filmed card with its picture
  #    and sound out of step, and only eyes would catch it). Two-value options use ":" inside the value
  #    (pan=l2r:1.12, focus=0.6:0.4) — "," is the k=v separator and stays out of values.
  SYNC=0; SUBSF=""; SUBS_MODE=append; PAN=""; PZ="$PAN_Z"; FX=0.5; FY=0.5; DRIFT=0; SPAN="$ZOOM_SPAN"; EASE="$KB_EASE"; SPANSET=0
  ENTER=""; EXITM=""; PUSH_DIR=""; JOIN=0; HANDLE=0; SOURCE_IN=0; SOURCE_OUT=""; EDIT_PRE=0; EDIT_POST=0.12
  case "${ZDIR:-auto}" in in|out|auto|none|punch|hold) : ;;
    *) say "✗ card $IDX: unknown zoom (column 4) — $ZDIR (in|out|auto|none|punch|hold)"; exit 1 ;; esac
  if [ -n "${OPTS:-}" ]; then
    IFS=',' read -ra OARR <<< "$OPTS"
    for KV in "${OARR[@]}"; do
      [ -z "$KV" ] && continue
      case "$KV" in
        join=*) JOIN="${KV#join=}" ;;
        handle=*) HANDLE="${KV#handle=}" ;;
        in=*) SOURCE_IN="${KV#in=}" ;;
        out=*) SOURCE_OUT="${KV#out=}" ;;
        pre=*) EDIT_PRE="${KV#pre=}" ;;
        post=*) EDIT_POST="${KV#post=}" ;;
        sync=1) SYNC=1 ;;
        sync=0) SYNC=0 ;;
        subs=*) SUBSF="${KV#subs=}"; [ -f "$SUBSF" ] || { say "✗ card $IDX: subs file missing — $SUBSF"; exit 1; } ;;
        subs-mode=append|subs-mode=replace) SUBS_MODE="${KV#subs-mode=}" ;;
        pan=*)  PAN="${KV#pan=}"; case "$PAN" in *:*) PZ="${PAN#*:}"; PAN="${PAN%%:*}";; esac
                case "$PAN" in l2r|r2l|u2d|d2u|tl2br|br2tl|tr2bl|bl2tr) : ;; *) say "✗ card $IDX: unknown pan direction — $PAN (l2r|r2l|u2d|d2u|tl2br|br2tl|tr2bl|bl2tr)"; exit 1;; esac
                PZ=$(awk -v z="$PZ" -v lo="$KB_ZOOM_MIN" -v hi="$KB_ZOOM_MAX" 'BEGIN{if(z<lo)z=lo; if(z>hi)z=hi; printf "%.3f", z}') ;;
        focus=*:*) FPT="${KV#focus=}"
                FX=$(awk -v v="${FPT%%:*}" 'BEGIN{if(v==""||v!=v+0){print "bad"; exit} if(v<0)v=0; if(v>1)v=1; printf "%.3f", v}')
                FY=$(awk -v v="${FPT#*:}"  'BEGIN{if(v==""||v!=v+0){print "bad"; exit} if(v<0)v=0; if(v>1)v=1; printf "%.3f", v}')
                { [ "$FX" = "bad" ] || [ "$FY" = "bad" ]; } && { say "✗ card $IDX: focus wants numbers 0..1 — $KV"; exit 1; } ;;
        focus=*) say "✗ card $IDX: focus needs fx:fy — $KV"; exit 1 ;;
        drift=1) DRIFT=1 ;;
        drift=0) DRIFT=0 ;;
        span=*) SPAN=$(awk -v v="${KV#span=}" 'BEGIN{if(v==""||v!=v+0){print "bad"; exit} if(v<0)v=0; if(v>1.5)v=1.5; printf "%.3f", v}')
                [ "$SPAN" = "bad" ] && { say "✗ card $IDX: span wants a number 0..1.5 — $KV"; exit 1; }
                SPANSET=1 ;;
        ease=*) EASE="${KV#ease=}"
                case "$EASE" in smooth|linear|in) : ;; *) say "✗ card $IDX: unknown ease — $EASE (smooth|linear|in)"; exit 1;; esac ;;
        # Scene-boundary transition — every mode is drawn **inside this card's own encode**, so the
        # concat stays stream-copy exact (see the §7.4 note). A dip keeps the card's frame count;
        # a moving join starts the next line at this card's first frame (§4.5).
        # `enter=` is the join in front of this card, `exit=` the one behind it. The edit compiler
        # writes both halves of a dip and reserves the outgoing live handle for a moving join;
        # an explicit value here only has to agree with the compiled plan.
        enter=1|enter=black)     ENTER=black ;;
        enter=white)             ENTER=white ;;
        enter=dissolve)          ENTER=dissolve ;;
        enter=jcut)              ENTER=jcut ;;
        enter=iris)              ENTER=iris ;;
        enter=blur)              ENTER=blur ;;
        enter=zoom)              ENTER=zoom ;;
        enter=push:*)            ENTER=push; PUSH_DIR="${KV#enter=push:}"
                case "$PUSH_DIR" in l2r|r2l|u2d|d2u) : ;; *) say "✗ card $IDX: unknown push direction — $PUSH_DIR (l2r|r2l|u2d|d2u)"; exit 1;; esac ;;
        enter=push)              say "✗ card $IDX: push needs a direction — enter=push:l2r|r2l|u2d|d2u"; exit 1 ;;
        enter=whip:*)            ENTER=whip; PUSH_DIR="${KV#enter=whip:}"
                case "$PUSH_DIR" in l2r|r2l|u2d|d2u) : ;; *) say "✗ card $IDX: unknown whip direction — $PUSH_DIR (l2r|r2l|u2d|d2u)"; exit 1;; esac ;;
        enter=whip)              say "✗ card $IDX: whip needs a direction — enter=whip:l2r|r2l|u2d|d2u"; exit 1 ;;
        enter=0|enter=cut)       ENTER=cut ;;
        exit=1|exit=black)       EXITM=black ;;
        exit=white)              EXITM=white ;;
        exit=0|exit=cut)         EXITM="" ;;
        enter=*|exit=*) say "✗ card $IDX: unknown transition — $KV (enter: jcut|cut|black|white|dissolve|iris|blur|zoom|push:<dir>|whip:<dir> · exit: black|white|cut)"; exit 1 ;;
        *) say "✗ card $IDX: unknown cards.tsv column-5 option — $KV"; exit 1 ;;
      esac
    done
  fi
  # Past the ZOOM_BASE headroom the zoompan window upscales the source — visible blur. Checked
  # after the option loop so pan=/drift= anywhere in the k=v list counts into the real base zoom
  # (pan base PZ, drift base DRIFT_Z, else 1 — the same bases the Ken Burns section uses below).
  # hold/none never zoom, and a pan card zooms only under column-4 in/out (auto and punch
  # keep a fixed scale on a pan) — span is unused there.
  if [ "$SPANSET" -eq 1 ] && [ "${ZDIR:-auto}" != "hold" ] && [ "${ZDIR:-auto}" != "none" ] \
     && ! { [ -n "$PAN" ] && [ "${ZDIR:-auto}" != "in" ] && [ "${ZDIR:-auto}" != "out" ]; }; then
    if [ -n "$PAN" ]; then BASEZ="$PZ"; elif [ "$DRIFT" -eq 1 ]; then BASEZ="$DRIFT_Z"; else BASEZ=1; fi
    awk -v s="$SPAN" -v b="$BASEZ" -v zw="${ZOOM_BASE%x*}" -v w="$W" 'BEGIN{exit !(b+s > zw/w)}' \
      && { say "⚠ card $IDX: base $BASEZ + span=$SPAN zooms past ZOOM_BASE/canvas (${ZOOM_BASE%x*}/$W) — raise ZOOM_BASE and feed a higher-res source"; WARN=1; }
  fi
  # A filmed card (sync) gets no margins — any pre-roll would start the picture at 0s while the sound alone lags.
  if [ "$SYNC" -eq 1 ]; then CPRE=0; CPOST=0; CMIN=0; else CPRE=$EDIT_PRE; CPOST=$EDIT_POST; CMIN=$MIN_DUR; fi

  # TOTF doesn't include this card yet, so it is exactly this card's start. Chapter marks and
  # step 9.5's music cues both key off this one number.
  printf '%s\t%s\n' "$IDX" "$(awk -v f="$TOTF" -v fps="$FPS" 'BEGIN{printf "%.4f", f/fps}')" >> work/cardstart.tsv
  if [ -n "$CHAPTSV" ]; then
    CHTS=$(awk -F'\t' -v i="$IDX" '$1==i{print $2; exit}' "$CHAPTSV")
    [ -n "$CHTS" ] && printf '%s\t%s\n' "$TOTF" "$CHTS" >> work/chapstart.tsv
  fi

  # ── 0) Load the card's segments (seg order guaranteed)
  awk -F'\t' -v i="$IDX" '$1==i' segs.tsv | sort -t"$(printf '\t')" -k2,2n > "work/seg$IDX.tsv"
  VARR=(); TARR=(); SARR=(); CARR=(); CSV=""
  while IFS=$'\t' read -r -u 4 _ _SEG SVIS STTS SSUB; do
    [ -z "${SVIS:-}" ] && continue
    VARR+=("$SVIS"); TARR+=("$STTS"); SARR+=("$SSUB")
    SC=$(printf '%s' "$STTS" | sed -E 's/[[:space:][:punct:]]//g' | wc -m | tr -d ' ')
    CARR+=("$SC"); CSV="${CSV}${CSV:+,}${SC}"
  done 4< "work/seg$IDX.tsv"
  M=${#VARR[@]}
  [ "$M" -ge 1 ] || { say "✗ card $IDX: no segments in segs.tsv"; exit 1; }
  TEXT=""; for t in "${TARR[@]}"; do TEXT="$TEXT$t"; done

  # ── Speechless card (MUTE) ──────────────────────────────────────────
  # Some cards have zero characters. The video cover sits there — no narration, the clip's own
  # sound carries it (same behavior as produce absolute rule 9), and cards.tsv brings a silent
  # wav of that length as the audio. With no speech, **speech rate isn't even defined.**
  # This card bypasses the audio machine entirely, because three spots break on silence (measured):
  #   ① silenceremove deletes all the silence, duration becomes N/A, and the next ffmpeg aborts
  #   ② loudnorm amplifies the silence and invents noise that wasn't there
  #   ③ speech rate t/r dies on division by zero (awk runtime error + set -e)
  # So trim, normalization and tempo correction are all skipped and the given audio is only
  # resampled to 48k. This card's duration is the **audio length as-is**, and that length comes
  # from the silent wav the cards.tsv producer (§6) made to match the clip.
  C=$(printf '%s' "$TEXT" | sed -E 's/[[:space:][:punct:]]//g' | wc -m | tr -d ' ')
  MUTE=0; [ "$C" -eq 0 ] && MUTE=1

  # ── 1) Audio: format detection → trim → loudnorm  (same as v2 · speechless resamples only)
  #   A sync card is the third kind — **normalization only**, no trim, no tempo correction. Cutting
  #   the ends desyncs the picture by that much, and loudnorm doesn't move time (click at 1.000s →
  #   1.000s, measured). If the clip is silent, loudnorm would pull the noise floor up to -16,
  #   so then only resample.
  if head -c 4 "$SRC" | LC_ALL=C grep -q RIFF; then INARGS=(-i "$SRC")
  else INARGS=(-f s16le -ar 24000 -ac 1 -i "$SRC"); fi
  ACTED_INTERVALS=$(node -e 'const rows=require("./tts-warnings.json").actedIntervals?.[process.argv[1]];if(rows)process.stdout.write(JSON.stringify(rows))' "$IDX")
  if [ -n "${JOINED:-}" ]; then
    cp "joined/n$IDX.wav" "work/t$IDX.wav"; SYNCNOTE="level from the join list"; MUTE=1
  elif [ "$SYNC" -eq 1 ]; then
    MEANV=$(ffmpeg -hide_banner "${INARGS[@]}" -af volumedetect -f null - 2>&1 | sed -n 's/.*mean_volume: \([-0-9.]*\) dB/\1/p')
    if [ -n "$MEANV" ] && awk -v v="$MEANV" 'BEGIN{exit !(v > -50)}'; then
      ffmpeg -y -v error "${INARGS[@]}" -af "loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000" -ac 1 -ar 48000 "work/t$IDX.wav"
      SYNCNOTE="live voice normalized (loudnorm)"
    else
      ffmpeg -y -v error "${INARGS[@]}" -af "aresample=48000" -ac 1 -ar 48000 "work/t$IDX.wav"
      SYNCNOTE="silent clip — normalization skipped"
    fi
    MUTE=1   # bypasses the audio machine below (rate/warnings/atempo) entirely — sound and picture are one body
  elif [ -n "$ACTED_INTERVALS" ]; then
    # The composition already contains measured anticipation and reaction intervals.
    ffmpeg -y -v error "${INARGS[@]}" -af "loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000" -ac 1 -ar 48000 "work/t$IDX.wav"
  elif [ "$MUTE" -eq 1 ]; then
    ffmpeg -y -v error "${INARGS[@]}" -af "aresample=48000" -ac 1 -ar 48000 "work/t$IDX.wav"
  else
    ffmpeg -y -v error "${INARGS[@]}" -af "
      silenceremove=start_periods=1:start_silence=0.10:start_threshold=-50dB:detection=peak,
      areverse,silenceremove=start_periods=1:start_silence=0.20:start_threshold=-55dB:detection=peak,areverse,
      loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000" -ac 1 -ar 48000 "work/t$IDX.wav"
  fi

  L0=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "work/t$IDX.wav")
  R0=$(awk -v c="$C" -v l="$L0" 'BEGIN{printf "%.2f", (c>0 && l>0)? c/l : 0}')
  if [ "$SYNC" -eq 1 ]; then say "· card $IDX filmed sync — ${SYNCNOTE}, no trim or tempo correction (audio ${L0}s is the card duration)"
  elif [ "$MUTE" -eq 1 ]; then say "· card $IDX speechless — trim/normalization/tempo correction skipped (audio kept as-is, ${L0}s)"; fi

  # ── 2) TTS regeneration advisory gate (same as v2)
  if [ "$MUTE" -eq 0 ] && awk -v r="$R0" -v lo="$RATE_LO" -v hi="$RATE_HI" 'BEGIN{exit !(r<lo || r>hi)}'; then
    say "⚠ REGEN recommended: card $IDX speech rate ${R0} chars/s — outside the allowed [${RATE_LO},${RATE_HI}]. Regenerate once with the same registry, then rebuild."
    WARN=1
  fi
  TAILV=$(ffmpeg -hide_banner -i "work/t$IDX.wav" -af "atrim=start=$(awk -v l="$L0" 'BEGIN{printf "%.3f",(l>0.2)?l-0.12:0}'),volumedetect" -f null - 2>&1 | sed -n 's/.*mean_volume: \([-0-9.]*\) dB/\1/p')
  if [ "$MUTE" -eq 0 ] && [ -n "$TAILV" ] && awk -v v="$TAILV" 'BEGIN{exit !(v > -20)}'; then
    say "⚠ REGEN recommended: card $IDX last 0.12s at ${TAILV}dB — the sentence may have been generated clipped. Listen and check."
    WARN=1
  fi

  # ── 3) Preserve narration tempo at 1.0x, including forced-alignment timing.
  F=1.0000
  cp "work/t$IDX.wav" "work/s$IDX.wav"
  L=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "work/s$IDX.wav")
  R=$(awk -v c="$C" -v l="$L" 'BEGIN{printf "%.2f", (c>0)? c/l : 0}')

  # ── 3.5) Forced aligner, started early. Word and phrase cues (§8) want the aligner's token
  #   times, and it loads its model on every call — about 3 s a card, 41 s across ep209's 14 cards
  #   (measured 2026-09-04), the loop's largest phase after the video encodes. Nothing between
  #   here and §8 reads its output, so it runs in the background under this card's encode (§7)
  #   and §8 waits for it — the 14-card build went from 291–297 s to 267–276 s. fd 3 is the
  #   cards.tsv reader — closed for the child so the loop's input never sits in a process that
  #   outlives an iteration.
  ALIGN_PID=""
  if [ "$SUB" = "1" ] && [ "$SUBS_MODE" != "replace" ] && { [ "$SUB_MODE" = "word" ] || [ "$SUB_MODE" = "phrase" ]; } && [ "$MUTE" -eq 0 ] && [ -x "$QWEN3_ASR_BIN" ]; then
    mkdir -p work/align
    "$QWEN3_ASR_BIN" --timestamps -f json --language Korean -o work/align "work/s$IDX.wav" > "work/align/s$IDX.log" 2>&1 3<&- &
    ALIGN_PID=$!
  fi

  # ── 4) Sentence-boundary detection (when there are 2+ segments) — M-1 silences (longest first),
  #        falling back to a char-count proportional split when there aren't enough
  BLIST=""; BMETHOD="single"
  if [ "$M" -gt 1 ]; then
    ffmpeg -hide_banner -nostats -i "work/s$IDX.wav" -af "silencedetect=noise=${SIL_DB}dB:d=$SIL_MIN" -f null - 2>&1 |
      awk '/silence_start:/{s=$NF}
           /silence_end:/{e=""; d=""; for(i=1;i<=NF;i++){if($i=="silence_end:")e=$(i+1); if($i=="silence_duration:")d=$(i+1)} if(e!="")print s, e, d}' \
      > "work/silraw$IDX.txt"
    awk -v L="$L" '$1>0.05 && $2<L-0.05' "work/silraw$IDX.txt" > "work/silin$IDX.txt"
    NSIL=$(wc -l < "work/silin$IDX.txt" | tr -d ' ')
    # The checked TTS tool writes <audio>.sentences.json beside an ElevenLabs take — the start of
    # every sentence in the WAV it shipped, with a fixed pause laid in before each. Snap those to
    # the detected silences and the boundary is the pause that was put there, not the longest
    # pause in the card (a comma can out-pause a period: 0.3–1.2s measured on ep401/ep411).
    SIDE="$SRC.sentences.json"; HB=""
    if [ "$NSIL" -ge $((M-1)) ] && [ -f "$SIDE" ]; then
      HB=$(python3 "$HERE/snap-boundaries.py" "$SIDE" "work/silin$IDX.txt" "$M" --tempo "$F" --wav "$SRC" 2>"work/snap$IDX.txt" || true)
      [ -z "$HB" ] && { say "⚠ card $IDX sentence sidecar did not match the detected pauses ($(head -1 "work/snap$IDX.txt")) — using the longest pauses instead."; WARN=1; }
    fi
    if [ -n "$ACTED_INTERVALS" ]; then
      HB=$(node -e 'const rows=JSON.parse(process.argv[1]);const n=Number(process.argv[2]);if(rows.length!==n)throw Error("Verified speech intervals differ from subtitle groups");console.log(rows.slice(1).map(i=>i.startSeconds).join(" "))' "$ACTED_INTERVALS" "$M")
    fi
    if [ -n "$HB" ]; then
      BLIST="$HB "
      BMETHOD="sidecar $((M-1))/$NSIL"
    elif [ "$NSIL" -ge $((M-1)) ]; then
      # boundary = end of the silence (start of the next sentence) — a reveal finishes appearing just before it
      BLIST=$(sort -k3,3gr "work/silin$IDX.txt" | head -n $((M-1)) | sort -k1,1g | awk '{printf "%s ", $2}')
      BMETHOD="detected $((M-1))/$NSIL"
    else
      BLIST=$(awk -v L="$L" -v c="$CSV" 'BEGIN{n=split(c,a,","); tot=0; for(i=1;i<=n;i++)tot+=a[i];
              cum=0; for(i=1;i<n;i++){cum+=a[i]; printf "%.3f ", L*cum/tot}}')
      BMETHOD="proportional fallback(silence $NSIL/$((M-1)))"
      say "⚠ card $IDX sentence-boundary detection failed (silence $NSIL/$((M-1))) — falling back to char-count proportions. Break the script's sentences apart clearly with periods."
      WARN=1
    fi
    # Over-short segment warning (a window under 0.9s makes reveals look overlapped)
    awk -v L="$L" 'BEGIN{p=0} {for(i=1;i<=NF;i++){if($i-p<0.9) short=1; p=$i}} END{if(L-p<0.9) short=1; exit !short}' <<< "$BLIST" \
      && { say "⚠ card $IDX segment window under 0.9s — rebalance the sentences."; WARN=1; }
  fi

  # ── 4.5) Apply the compiled split edit; missing joins cannot fall back silently.
  [ -n "$ENTER" ] || { say "Missing compiled transition for card $IDX"; exit 1; }
  case "$ENTER" in jcut|dissolve|iris|blur|zoom|push|whip) CPRE=0 ;; esac

  # ── 5) Fix the card duration + assemble sample-accurate audio (same as v2 — the source of zero drift)
  D0=$(awk -v p="$CPRE" -v l="$L" -v q="$CPOST" 'BEGIN{printf "%.6f", p+l+q}')
  D1=$(awk -v d="$D0" -v m="$CMIN" 'BEGIN{printf "%.6f", (d>m)?d:m}')
  if [ -n "${SOURCE_OUT:-}" ]; then
    D1=$(awk -v a="$SOURCE_IN" -v b="$SOURCE_OUT" 'BEGIN{printf "%.9f", b-a}')
    awk -v d="$D1" -v p="$CPRE" -v l="$L" 'BEGIN{exit !(p+l<=d+0.00002)}' \
      || { say "card $IDX: narration exceeds the source edit; shorten the voice or extend edit.out"; exit 1; }
  fi
  FRAMES=$(node "$HERE/frame-clock.js" "$D1" "$FPS")
  D=$(awk -v n="$FRAMES" -v f="$FPS" 'BEGIN{printf "%.6f", n/f}')
  # Subtitle inputs use this measured frame clock, not the storyboard's estimated
  # duration. Check and snapshot before encoding any card audio or video.
  if [ -n "${SUBSF:-}" ]; then
    node "$HERE/explicit-subtitles.js" "$PWD" "$STORYBOARD" "$IDX" "$FRAMES/$FPS" "$(awk -v f="$TOTF" -v fps="$FPS" 'BEGIN{printf "%.12f",f/fps}')" > "work/subs$IDX.checked.tsv"
    SUBSF="work/subs$IDX.checked.tsv"
  fi
  SAMPLES=$((FRAMES * SPF))
  HANDLE_FRAMES=$(awk -v d="$HANDLE" -v f="$FPS" 'BEGIN{printf "%d", int(d*f+0.999999)}')
  RENDER_FRAMES=$((FRAMES + HANDLE_FRAMES))
  RENDER_D=$(awk -v n="$RENDER_FRAMES" -v f="$FPS" 'BEGIN{printf "%.6f", n/f}')
  awk -v j="$JOIN" -v d="$D" 'BEGIN{exit !(j<=d/3)}' || { say "card $IDX: transition exceeds one third of the card; shorten edit.transitionSeconds"; exit 1; }
  if awk -v d="$D" -v m="$MAX_DUR" 'BEGIN{exit !(d>m)}'; then
    say "⚠ card $IDX duration ${D}s > ${MAX_DUR}s — shorten the script."
    WARN=1
  fi
  PRE_MS=$(awk -v p="$CPRE" 'BEGIN{printf "%d", p*1000}')
  ffmpeg -y -v error -i "work/s$IDX.wav" \
    -af "adelay=${PRE_MS}:all=1,apad=whole_len=$SAMPLES,atrim=end_sample=$SAMPLES" \
    -ac "${AC:-1}" -ar 48000 "work/n$IDX.wav"

  # ── 6) Flatten reveals + compute transition times
  #   Don't tie the state count to the sentence count — listing segs.tsv visuals with '|' makes sub-reveals.
  #   Using only a bundle's last state dumps 2 bullets + the source into one transition (measured defect in the first v4).
  #   reveal-timing.py works the times back from the narration's pauses — a fixed lead can't match variable pauses.
  BARR=(); for b in $BLIST; do BARR+=("$b"); done
  FVIS=(); SUBS=""
  for ((j=0; j<M; j++)); do
    IFS='|' read -r -a SUBV <<< "${VARR[$j]}"
    SUBS="${SUBS}${SUBS:+,}${#SUBV[@]}"
    for v in "${SUBV[@]}"; do FVIS+=("$v"); done
  done
  GROUPED=0; GIN=(); GFR=()
  node "$HERE/video-groups.js" "$PWD" "$STORYBOARD" "$IDX" "$FPS" "$FRAMES" "$HANDLE_FRAMES" > "work/groups$IDX.tsv"
  if [ -s "work/groups$IDX.tsv" ]; then
    GROUPED=1; FVIS=(); FOFF=(); FDUR=()
    while IFS=$'\t' read -r -u 4 file source frames start; do
      FVIS+=("$file"); GIN+=("$source"); GFR+=("$frames")
      FOFF+=("$(awk -v n="$start" -v f="$FPS" 'BEGIN{printf "%.9f",n/f}')"); FDUR+=(0)
    done 4< "work/groups$IDX.tsv"
  fi
  MV=${#FVIS[@]}
  if [ "$GROUPED" = 0 ]; then
  FOFF=(0); FDUR=("$REVEAL_D")      # [0] is the base state — no transition
  if [ "$MV" -gt 1 ]; then
    FB=""; case "$BMETHOD" in 'proportional fallback'*) FB="--fallback";; esac   # an empty array dies under set -u in bash 3.2
    TIMING=$(python3 "$HERE/reveal-timing.py" --pre "$CPRE" --speech "$L" --dur "$D" \
      --fade "$REVEAL_D" --gap "$REVEAL_GAP" --lead "$REVEAL_LEAD" \
      --silences "work/silin$IDX.txt" --bounds "$BLIST" --subs "$SUBS" \
      $FB --report 2>"work/rt$IDX.txt")
    while IFS=$'\t' read -r o d _w; do [ -n "$o" ] && { FOFF+=("$o"); FDUR+=("$d"); }; done <<< "$TIMING"
    [ "${#FOFF[@]}" -eq "$MV" ] || { say "✗ card $IDX transition-time computation failed (${#FOFF[@]}/$MV)"; exit 1; }
    GMIN=$(paste <(printf '%s\n' "${FOFF[@]:1}") <(printf '%s\n' "${FDUR[@]:1}") \
           | awk -v d="$D" '{if(NR>1){g=$1-pe; if(m==""||g<m)m=g} pe=$1+$2} END{g=d-pe; if(m==""||g<m)m=g; printf "%.2f", m}')
    awk -v g="$GMIN" 'BEGIN{exit !(g < 0.40)}' \
      && { say "⚠ card $IDX min gap between reveals ${GMIN}s (<0.40s) — the appearances look overlapped. Lengthen the sentence or drop bullets."; WARN=1; }
  fi
  fi # legacy reveal timing; explicit video groups use output-frame cuts
  # State completeness check — reads the k out of the capture convention filename …r<k>.png
  # (pure b-roll segments naturally drop out).
  #   ① skipped → several elements appear at once in that transition
  #   ② last state never reached → the last element never shows up in the video
  #   ② can't be seen from filenames alone. It needs cards/reveals.tsv (idx<TAB>total-states,
  #   which capture-reveals.sh writes while capturing) — without it only ① runs and the report says so.
  RSEQ=$(printf '%s\n' "${FVIS[@]}" | sed 's/.*:://' | sed -nE 's/.*r([0-9]+)\.png$/\1/p' | sort -n -u)
  if [ -n "$RSEQ" ]; then
    MISS=$(awk 'NR==1{p=$1; next} {if($1>p+1) for(k=p+1;k<$1;k++) printf "r%d ", k; p=$1}' <<< "$RSEQ")
    [ -n "$MISS" ] && { say "⚠ card $IDX missing reveal state: $MISS — several elements appear at once in one transition. Split that segment's visual with '|' into sub-reveals."; WARN=1; }
    if [ -n "$RTOTAL" ]; then
      RN=$(awk -F'\t' -v i="$IDX" '$1==i{print $2}' "$RTOTAL" | head -1)
      RMAX=$(tail -1 <<< "$RSEQ")
      if [ -n "$RN" ] && [ "$RMAX" -lt $((RN - 1)) ]; then
        say "⚠ card $IDX last reveal state unused: only up to r$RMAX is used (${RN} states total) — the element in r$((RN-1)) (last bullet/source) never shows up in the video."
        WARN=1
      fi
    fi
  fi

  # ── 7) Continuous video/reveal inputs followed by the planned camera and live join.
  # @ starts a reveal clip at its own in-point; a shared video advances with the timeline.
  # Every source must cover its visible interval, including the final outgoing handle.
  INS=(); FILT=""; NIN=0
  if [ -n "${JOINED:-}" ]; then cp "joined/v$IDX.mp4" "work/v$IDX.mp4"; ZD=joined; else
  # Several dialogue lines can share one continuous filmed source. Reopening that
  # source at sentence boundaries adds needless fades and fractional seek drift.
  if [ "${SYNC:-0}" = 1 ] && [ "${GROUPED:-0}" = 0 ] && [ "$MV" -gt 1 ]; then
    SAME_SOURCE=1
    for VIS in "${FVIS[@]}"; do [ "$VIS" = "${FVIS[0]}" ] || SAME_SOURCE=0; done
    case "${FVIS[0]}" in @*|*::*) SAME_SOURCE=0 ;; esac
    if [ "$SAME_SOURCE" = 1 ]; then FVIS=("${FVIS[0]}"); FOFF=(0); MV=1; fi
  fi
  j=0
  for VIS in "${FVIS[@]}"; do
    if [ "$j" -eq 0 ]; then
      if [ "$MV" -gt 1 ]; then T=$(awk -v o="${FOFF[1]}" 'BEGIN{printf "%.3f", o+1.0}')
      else T=$(awk -v d="$RENDER_D" 'BEGIN{printf "%.3f", d+0.5}'); fi
    else
      T=$(awk -v d="$RENDER_D" -v o="${FOFF[$j]}" 'BEGIN{printf "%.3f", d-o+1.0}')
    fi
    BASE="$VIS"; OVL=""
    case "$VIS" in *::*) BASE="${VIS%%::*}"; OVL="${VIS#*::}";; esac
    ONESHOT=0; case "$BASE" in @*) ONESHOT=1; BASE="${BASE#@}";; esac
    BI=$NIN; HOLD=""
    case "$BASE" in
      *.mp4|*.mov|*.m4v|*.webm|*.MP4|*.MOV|*.M4V|*.WEBM)
          BDUR=$(ffprobe -v error -select_streams v:0 -show_entries stream=duration -of csv=p=0 "$BASE")
          [ "$BDUR" != "N/A" ] || { say "card $IDX: source needs a measurable video duration; remux it before assembly"; exit 1; }
          if [ "$ONESHOT" = "1" ]; then OFFSET=0; else OFFSET=${FOFF[$j]}; fi
          SS=$(awk -v s="$SOURCE_IN" -v o="$OFFSET" 'BEGIN{printf "%.6f", s+o}')
          # Only the final reveal needs an outgoing handle. Earlier states end at their next reveal.
          if [ "$j" -eq $((MV-1)) ]; then END_D=$RENDER_D;
          else END_D=$(awk -v o="${FOFF[$((j+1))]}" -v f="${FDUR[$((j+1))]}" 'BEGIN{print o+f}'); fi
          NEED=$(awk -v s="$SOURCE_IN" -v e="$END_D" -v o="$OFFSET" -v start="${FOFF[$j]}" 'BEGIN{printf "%.6f", s+e-start+o}')
          if [ "${GROUPED:-0}" = 1 ]; then
            SS=${GIN[$j]}
            NEED=$(awk -v s="$SS" -v n="${GFR[$j]}" -v f="$FPS" 'BEGIN{printf "%.9f",s+n/f}')
            T=$(awk -v n="${GFR[$j]}" -v f="$FPS" 'BEGIN{printf "%.9f",n/f}')
          fi
          # A frame samples its start, not its end. Mixed-rate sources may cover
          # the last output sample even when the audio clock rounds up to a frame.
          awk -v actual="$BDUR" -v needed="$NEED" -v fps="$FPS" \
            'BEGIN{exit !(actual+0.00001>=needed || actual>needed-1/fps+0.00001)}' \
            || { say "card $IDX: source needs ${NEED}s including live handle; has ${BDUR}s. Choose an earlier edit.in, shorten/replan the cut, or regenerate. No freeze or loop substitution."; exit 1; }
          case " $REUSED_VIDEO_SHOTS " in *" $IDX "*)
            [ "${VIDEO_WARNINGS_APPROVED:-0}" = 1 ] || awk -v actual="$BDUR" -v needed="$D" -v start="$SOURCE_IN" -v render="$RENDER_D" 'BEGIN{d=actual-needed; if(d<0)d=-d; exit !(d<=0.05 && start==0 && render==needed)}' \
              || { say "Reused card $IDX duration differs or requests trimming/live handles; use the complete imported clip with no source offset or outgoing handle."; exit 1; } ;;
          esac
          INS+=(-ss "$SS" -t "$T" -i "$BASE")
        ;;
      *) INS+=(-loop 1 -framerate "$FPS" -t "$T" -i "$BASE") ;;
    esac
    NIN=$((NIN+1))
    GTRIM=""; if [ "${GROUPED:-0}" = 1 ]; then GTRIM="trim=end_frame=${GFR[$j]},setpts=PTS-STARTPTS,"; fi
    FILT+="[$BI:v]${HOLD}scale=$W:$H:force_original_aspect_ratio=increase:flags=lanczos,crop=$W:$H,setpts=PTS-STARTPTS,fps=$FPS:eof_action=pass,${GTRIM}settb=AVTB,setsar=1,format=yuv420p[b$j];"
    if [ -n "$OVL" ]; then
      OI=$NIN
      INS+=(-loop 1 -framerate "$FPS" -t "$T" -i "$OVL")
      NIN=$((NIN+1))
      FILT+="[$OI:v]format=rgba,settb=AVTB[o$j];[b$j][o$j]overlay=x=0:y=0:eof_action=repeat,format=yuv420p[i$j];"
    else
      FILT+="[b$j]null[i$j];"
    fi
    j=$((j+1))
  done
  CUR="[i0]"
  if [ "${GROUPED:-0}" = 1 ] && [ "$MV" -gt 1 ]; then
    for ((j=1; j<MV; j++)); do CUR+="[i$j]"; done
    FILT+="${CUR}concat=n=$MV:v=1:a=0[gcut];"; CUR="[gcut]"
  else
  for ((j=1; j<MV; j++)); do
    FILT+="${CUR}[i$j]xfade=transition=fade:duration=${FDUR[$j]}:offset=${FOFF[$j]}[x$j];"
    CUR="[x$j]"
  done
  fi
  # Ken Burns (in=push in / out=pull out); auto alternates on the card's odd/even index — the rhythm
  #   changes cut to cut.
  #   z must be written as a function of the output frame number on. The common accumulating idiom
  #   min(zoom+step,top) does not work at d=1 — zoompan restarts the sequence on every input frame,
  #   resetting zoom to its initial value, so step never accumulates
  #   (measured on ffmpeg 7.1.1: an element is 360px wide in both the first and last frame of a 3s
  #   clip = zero zoom).
  #   Every motion runs on the eased progress E (smoothstep) — a constant-speed ramp starts and stops
  #   like a machine, and the ease is what reads as an operated camera. KB_EASE=linear restores the ramp.
  #   The window position comes from the focus point (default 0.5:0.5 = centre — identical to the old
  #   centre expressions); drift adds a two-sine wobble on top and a DRIFT_Z base scale for margin.
  ZLAST=$(( RENDER_FRAMES > 1 ? RENDER_FRAMES - 1 : 1 ))
  ZD="${ZDIR:-auto}"
  if [ "$ZD" = "auto" ]; then if [ $((N % 2)) -eq 1 ]; then ZD=in; else ZD=out; fi; fi
  # Default still move (no span= written): KB_RATE × card seconds, capped so the total scale
  # stays under KB_ZMAX on top of this card's base (pan scale · drift 1.04 · else 1) — a pan
  # card keeps the 3.5% floor on its zoom drift, the travel is its motion. A written span= is
  # the storyboard ladder's decision and passes through untouched. Only still cards take this
  # ladder (stillcards.txt, written by the pre-flight pass): a filmed clip already moves, and
  # a 10% push on top of it — the overlay's baked title included — shakes the frame.
  if [ "$SPANSET" -eq 0 ] && grep -qxF "$IDX" stillcards.txt; then
    if [ -n "$PAN" ]; then KBB="$PZ"; elif [ "$DRIFT" -eq 1 ]; then KBB="$DRIFT_Z"; else KBB=1; fi
    SPAN=$(awk -v r="$KB_RATE" -v d="$D" -v zmax="$KB_ZMAX" -v b="$KBB" -v floor="$ZOOM_SPAN" \
      'BEGIN{s=r*d; c=zmax-b; if(s>c)s=c; if(s<floor)s=floor; printf "%.3f", s}')
  fi
  PEXPR="(on/$ZLAST)"
  # Per-card EASE (ease= option, default KB_EASE). "in" accelerates to the cut point — quadratic
  # progress, so the rate climbs linearly and peaks exactly where the cut lands (the action/CTA
  # register measured in 1eabc4fb:docs/research/2026-08-26-still-photo-camera-motion).
  case "$EASE" in linear) E="$PEXPR" ;; in) E="($PEXPR*$PEXPR)" ;; *) E="($PEXPR*$PEXPR*(3-2*$PEXPR))" ;; esac
  KTAG=""
  # A pan card reports its span only when the zoom drift actually uses it — pan + in/out runs
  # PZE=($PZ+$SPAN*$E); pan + auto is a fixed scale and the number would be noise.
  [ "$SPAN" != "$ZOOM_SPAN" ] && [ "$ZD" != hold ] && [ "$ZD" != none ] \
    && { [ -z "$PAN" ] || [ "$ZDIR" = in ] || [ "$ZDIR" = out ]; } && KTAG="+span=$SPAN"
  [ "$EASE" != "$KB_EASE" ] && KTAG="$KTAG+ease-$EASE"
  if [ "$DRIFT" -eq 1 ]; then
    DXE="+$DRIFT_AMP*(0.6*sin(2*PI*$DRIFT_F1*on/$FPS)+0.4*sin(2*PI*$DRIFT_F2*on/$FPS+1.7))"
    DYE="+0.7*$DRIFT_AMP*(0.6*sin(2*PI*$DRIFT_F1*on/$FPS+0.9)+0.4*sin(2*PI*$DRIFT_F2*on/$FPS+2.6))"
    ZBASE="$DRIFT_Z"; DTAG="+drift"
  else DXE=""; DYE=""; ZBASE=1; DTAG=""; fi
  FTAG=""; case "$FX:$FY" in 0.5:0.5|0.500:0.500) : ;; *) FTAG="@$FX:$FY";; esac
  if [ "$ZD" = "none" ]; then
    # No Ken Burns — a card whose picture already moves, like filmed footage. It doesn't scale the source (scale=ZB) either.
    FILT+="${CUR}format=yuv420p[vkb];"
  elif [ -n "$PAN" ]; then
    # Pan — the window travels; the cross axis stays centred (the pan owns the path, focus= is ignored).
    # Travel = W(z-1) (horizontal) / H(z-1) (vertical) — ~130px at z=1.12 on either canvas orientation.
    case "$PAN" in
      l2r)   PX="(iw-iw/zoom)*$E";     PY="ih/2-(ih/zoom/2)" ;;
      r2l)   PX="(iw-iw/zoom)*(1-$E)"; PY="ih/2-(ih/zoom/2)" ;;
      u2d)   PX="iw/2-(iw/zoom/2)";    PY="(ih-ih/zoom)*$E" ;;
      d2u)   PX="iw/2-(iw/zoom/2)";    PY="(ih-ih/zoom)*(1-$E)" ;;
      tl2br) PX="(iw-iw/zoom)*$E";     PY="(ih-ih/zoom)*$E" ;;
      br2tl) PX="(iw-iw/zoom)*(1-$E)"; PY="(ih-ih/zoom)*(1-$E)" ;;
      tr2bl) PX="(iw-iw/zoom)*(1-$E)"; PY="(ih-ih/zoom)*$E" ;;
      bl2tr) PX="(iw-iw/zoom)*$E";     PY="(ih-ih/zoom)*(1-$E)" ;;
    esac
    # Column 4 in/out layers a ZOOM_SPAN zoom drift over the travel (Ken Burns proper); auto = fixed scale
    case "$ZDIR" in
      in)  PZE="($PZ+$SPAN*$E)";     ZD="pan:$PAN@$PZ+in" ;;
      out) PZE="($PZ+$SPAN*(1-$E))"; ZD="pan:$PAN@$PZ+out" ;;
      *)   PZE="$PZ";                     ZD="pan:$PAN@$PZ" ;;
    esac
    ZD="$ZD$DTAG$KTAG"
    FILT+="${CUR}scale=$ZB:flags=lanczos,zoompan=z='$PZE':x='$PX$DXE':y='$PY$DYE':d=1:s=${W}x${H}:fps=$FPS,format=yuv420p[vkb];"
  else
    case "$ZD" in
      punch) # ZOOM_SPAN (3.5%) lands in the first PUNCH_D seconds (ease-out), then the window keeps
             # creeping (smoothstep — velocity 0 at the join, 0 at the cut) up to the card's span by
             # the last frame. The hit is the hook's first-frame movement; the creep is what keeps
             # the cover from sitting frozen behind the title for the next four seconds. A span at
             # or under the landing size is the old punch-and-hold.
             PF=$(awk -v d="$PUNCH_D" -v fps="$FPS" 'BEGIN{f=int(d*fps+0.5); if(f<1)f=1; print f}')
             PP="(min(on/$PF,1))"
             PLAND=$(awk -v s="$SPAN" -v l="$ZOOM_SPAN" 'BEGIN{printf "%.3f", (s<l)?s:l}')
             PCREEP=$(awk -v s="$SPAN" -v l="$PLAND" 'BEGIN{c=s-l; if(c<0)c=0; printf "%.3f", c}')
             PT=$(( ZLAST > PF ? ZLAST - PF : 1 ))
             PC="(max(0,(on-$PF)/$PT))"
             ZEXPR="($ZBASE+$PLAND*(1-(1-$PP)*(1-$PP))+$PCREEP*$PC*$PC*(3-2*$PC))" ;;
      hold)  ZEXPR="$ZBASE" ;;
      out)   ZEXPR="($ZBASE+$SPAN*(1-$E))" ;;
      *)     ZEXPR="($ZBASE+$SPAN*$E)" ;;
    esac
    ZD="$ZD$FTAG$DTAG$KTAG"
    FILT+="${CUR}scale=$ZB:flags=lanczos,zoompan=z='$ZEXPR':x='(iw-iw/zoom)*$FX$DXE':y='(ih-ih/zoom)*$FY$DYE':d=1:s=${W}x${H}:fps=$FPS,format=yuv420p[vkb];"
  fi
  # ── 7.4) Draw the moving handle inside the incoming card, preserving its audio clock.
  # The predecessor rendered extra unseen frames; no last-frame snapshot or tail replay.
  # Incoming video runs underneath the join, so essential opening action must follow it.
  # Dips fade each side independently. Music and subtitles retain their absolute timing.
  VF_FADE=""; SRCL="[vkb]"
  if [ -n "$EXITM" ]; then
    # Half the seam belongs to each side, and it has to fit the shorter card: never more than
    # a quarter of this card, so a 1-second insert dips rather than blinking through black.
    SF_D=$(awk -v d="$SCENE_FADE" -v dur="$D1" 'BEGIN{m=dur/4; if(d>m)d=m; if(d<0.02)d=0.02; printf "%.3f", d}')
    VF_FADE=",fade=t=out:st=$(awk -v t="$D1" -v d="$SF_D" 'BEGIN{printf "%.3f", t-d}'):d=$SF_D:c=$EXITM"
    ZD="$ZD exit:$EXITM@$SF_D"
  fi
  case "$ENTER" in
    black|white)
      SF_D=$(awk -v d="$SCENE_FADE" -v dur="$D1" 'BEGIN{m=dur/4; if(d>m)d=m; if(d<0.02)d=0.02; printf "%.3f", d}')
      VF_FADE=",fade=t=in:st=0:d=$SF_D:c=$ENTER$VF_FADE"
      ZD="$ZD enter:$ENTER@$SF_D" ;;
    dissolve|push|jcut|iris|blur|whip|zoom)
      [ -n "$PREVIDX" ] || { say "✗ card $IDX: enter=$ENTER has no card in front of it to carry — the first card can only dip"; exit 1; }
      TAILCLIP="work/handle$PREVIDX.mp4"
      [ -f "$TAILCLIP" ] || { say "✗ card $IDX: enter=$ENTER needs card $PREVIDX's live handle — $TAILCLIP is missing"; exit 1; }
      [ -z "$PREVEXIT" ] || { say "card $IDX: moving handle conflicts with the outgoing dip"; exit 1; }
      TD=$(awk -v d="$JOIN" -v f="$FPS" 'BEGIN{printf "%.6f", int(d*f+0.999999)/f}')
      INS+=(-t "$TD" -i "$TAILCLIP")
      TI=$NIN; NIN=$((NIN+1))
      FILT+="[$TI:v]scale=$W:$H:force_original_aspect_ratio=increase:flags=lanczos,crop=$W:$H,fps=$FPS,settb=AVTB,setsar=1"
      if [ "$ENTER" = "dissolve" ]; then
        FILT+=",format=yuva420p,fade=t=out:st=0:d=$TD:alpha=1[tcar];"
        FILT+="[vkb][tcar]overlay=0:0:eof_action=pass:repeatlast=0,format=yuv420p[vtr];"
      elif [ "$ENTER" = "jcut" ]; then
        # Continue the outgoing footage for TD, then cut. The new line is already playing (CPRE=0, §4.5).
        FILT+=",format=yuv420p[tcar];"
        FILT+="[vkb][tcar]overlay=0:0:enable='lt(t,$TD)':eof_action=pass:repeatlast=0,format=yuv420p[vtr];"
      elif [ "$ENTER" = "iris" ] || [ "$ENTER" = "blur" ]; then
        # xfade composites the two pictures itself, so the carried frame needs no alpha ramp.
        # It also wants both inputs on one timebase — vkb comes out of zoompan without one, so
        # stamp it here rather than in the three places vkb is built (§7.2 stays untouched).
        case "$ENTER" in iris) XFT=circleopen ;; *) XFT=hblur ;; esac
        FILT+=",format=yuv420p[tcar];[vkb]settb=AVTB,setsar=1[vkbx];"
        FILT+="[tcar][vkbx]xfade=transition=$XFT:duration=$TD:offset=0,format=yuv420p[vtr];"
      elif [ "$ENTER" = "whip" ]; then
        # A push with the smear a fast pan leaves. The blur runs along the travel axis only —
        # blurring both axes reads as out-of-focus, not as speed.
        case "$PUSH_DIR" in
          l2r) OXY="x='W*t/$TD':y=0";  WB="sizeX=$WHIP_BLUR:sizeY=1" ;;
          r2l) OXY="x='-W*t/$TD':y=0"; WB="sizeX=$WHIP_BLUR:sizeY=1" ;;
          u2d) OXY="x=0:y='H*t/$TD'";  WB="sizeX=1:sizeY=$WHIP_BLUR" ;;
          d2u) OXY="x=0:y='-H*t/$TD'"; WB="sizeX=1:sizeY=$WHIP_BLUR" ;;
        esac
        FILT+=",avgblur=$WB,format=yuv420p[tcar];"
        FILT+="[vkb][tcar]overlay=$OXY:eof_action=pass:repeatlast=0,format=yuv420p[vtr];"
      elif [ "$ENTER" = "zoom" ]; then
        # The carried frame grows past the camera and thins out as it goes. Doubling it first
        # keeps the growing window off the upscaler; the alpha ramp finishes at 65% of the join
        # so the last third is the new card alone — a frame still visible at full size reads as
        # a second picture stuck on top.
        ZAF=$(awk -v t="$TD" 'BEGIN{printf "%.3f", t*0.65}')
        FILT+=",scale=$((W*2)):-1:flags=lanczos,zoompan=z='1+$ZOOM_THRU*on/($FPS*$TD)':x='(iw-iw/zoom)/2':y='(ih-ih/zoom)/2':d=1:s=${W}x${H}:fps=$FPS,settb=AVTB,setsar=1"
        FILT+=",format=yuva420p,fade=t=out:st=0:d=$ZAF:alpha=1[tcar];"
        FILT+="[vkb][tcar]overlay=0:0:eof_action=pass:repeatlast=0,format=yuv420p[vtr];"
      else
        # The carried frame slides off in the named direction, uncovering this card underneath.
        case "$PUSH_DIR" in
          l2r) OXY="x='W*t/$TD':y=0" ;;
          r2l) OXY="x='-W*t/$TD':y=0" ;;
          u2d) OXY="x=0:y='H*t/$TD'" ;;
          d2u) OXY="x=0:y='-H*t/$TD'" ;;
        esac
        FILT+=",format=yuv420p[tcar];"
        FILT+="[vkb][tcar]overlay=$OXY:eof_action=pass:repeatlast=0,format=yuv420p[vtr];"
      fi
      SRCL="[vtr]"
      ZD="$ZD enter:$ENTER${PUSH_DIR:+:$PUSH_DIR}@$TD" ;;
  esac
  FILT+="${SRCL}null${VF_FADE}[vout]"

  # Split a continuous render at the audio boundary. The handle starts at the NEXT
  # frame, never a replay or a frozen copy of the outgoing card's tail.
  if [ "$HANDLE_FRAMES" -gt 0 ]; then
    FILT+=";[vout]split=2[body][future];[body]trim=end_frame=$FRAMES,setpts=PTS-STARTPTS[vbody];[future]trim=start_frame=$FRAMES:end_frame=$RENDER_FRAMES,setpts=PTS-STARTPTS[vhandle]"
    ffmpeg -y -v error "${INS[@]}" -filter_complex "$FILT" \
      -map '[vbody]' -frames:v "$FRAMES" -r "$FPS" -fps_mode cfr -c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p "work/v$IDX.mp4" \
      -map '[vhandle]' -frames:v "$HANDLE_FRAMES" -r "$FPS" -fps_mode cfr -c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p "work/handle$IDX.mp4"
  else
    ffmpeg -y -v error "${INS[@]}" -filter_complex "$FILT" -map '[vout]' \
      -frames:v "$FRAMES" -r "$FPS" -fps_mode cfr -c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p "work/v$IDX.mp4"
  fi
  fi
  ACTUAL_FRAMES=$(ffprobe -v error -count_frames -select_streams v:0 -show_entries stream=nb_read_frames -of csv=p=0 "work/v$IDX.mp4")
  [ "$ACTUAL_FRAMES" = "$FRAMES" ] || { say "card $IDX: rendered $ACTUAL_FRAMES frames, expected $FRAMES"; exit 1; }
  if [ "$HANDLE_FRAMES" -gt 0 ]; then
    ACTUAL_HANDLE=$(ffprobe -v error -count_frames -select_streams v:0 -show_entries stream=nb_read_frames -of csv=p=0 "work/handle$IDX.mp4")
    [ "$ACTUAL_HANDLE" = "$HANDLE_FRAMES" ] || { say "card $IDX: incomplete live handle"; exit 1; }
  fi
  printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "$IDX" "$TOTF" "$FRAMES" "$ENTER${PUSH_DIR:+:$PUSH_DIR}" "$JOIN" "$HANDLE_FRAMES" "$SOURCE_IN" >> work/edit-timeline.tsv
  PREVIDX="$IDX"; PREVEXIT="$EXITM"

  # ── 7.5) Segment BGM mute windows
  #   The time base is **the visual's appearance time FOFF**, not the sentence boundary. xfade starts
  #   playing the later input from its 0s at the offset, so aligning to the boundary puts the sound
  #   three or four characters ahead of the picture.
  CS0=$(awk -v f="$TOTF" -v fps="$FPS" 'BEGIN{printf "%.4f", f/fps}')
  if [ -s work/music-drop-segments.tsv ]; then
    FJ=0
    for ((j=0; j<M; j++)); do
      SN=$(awk -F, -v k=$((j+1)) 'NR==1{print $k}' <<< "$SUBS")
      if awk -F'\t' -v i="$IDX" -v s="$j" '$1==i && $2==s{found=1;exit} END{exit !found}' work/music-drop-segments.tsv; then
        VISUAL_WS=$(awk -v c="$CS0" -v o="${FOFF[$FJ]}" 'BEGIN{printf "%.3f", c+o}')
        if [ "$j" -lt $((M-1)) ]; then WE=$(awk -v c="$CS0" -v p="$CPRE" -v b="${BARR[$j]}" 'BEGIN{printf "%.3f", c+p+b}')
        else WE=$(awk -v c="$CS0" -v d="$D" 'BEGIN{printf "%.3f", c+d}'); fi
        printf '%s\t%s\n' "$VISUAL_WS" "$WE" >> work/bgmgate.list
        say "· card $IDX seg $j: BGM off @${VISUAL_WS}s–${WE}s"
      fi
      FJ=$((FJ + SN))
    done
  fi

  # Resolve authored music curves against the actual rendered shot duration.
  if [ "$MUSIC_TIMELINE" != "1" ] && [ -f music-gain.tsv ]; then
    while IFS=$'\t' read -r _ POINTS; do
      END=$(awk -v s="$CS0" -v d="$D" 'BEGIN{printf "%.4f", s+d}')
      printf '%s\t%s\t%s\n' "$CS0" "$END" "$POINTS" >> work/music-gain.list
    done < <(awk -F'\t' -v i="$IDX" '$1==i' music-gain.tsv)
  fi

  # Shot-relative, music-only silence windows. Narration and room tone keep playing.
  if [ -n "$SILTSV" ]; then
    while IFS=$'\t' read -r _ SS SE SCOPE; do
      [ "${SCOPE:-music}" = "music" ] || { say "✗ card $IDX: unsupported silence scope ${SCOPE:-}"; exit 1; }
      awk -v s="$SS" -v e="$SE" -v d="$D" 'BEGIN{exit !(s>=0 && e>s && e<=d+0.001)}' \
        || { say "✗ card $IDX: silence ${SS}–${SE}s is outside the ${D}s shot"; exit 1; }
      WS=$(awk -v c="$CS0" -v o="$SS" 'BEGIN{printf "%.3f", c+o}')
      WE=$(awk -v c="$CS0" -v o="$SE" 'BEGIN{printf "%.3f", c+o}')
      printf '%s\t%s\n' "$WS" "$WE" >> work/bgmgate.list
      say "· card $IDX: music silence @${WS}s–${WE}s"
    done < <(awk -F'\t' -v i="$IDX" '$1==i' "$SILTSV")
  fi

  # ── 8) ASS subtitle lines (the subtitle-text column) — times are card absolute offsets (cumulative frames/FPS)
  if [ "$SUB" = "1" ]; then
    CS=$(awk -v f="$TOTF" -v fps="$FPS" 'BEGIN{printf "%.4f", f/fps}')
    if [ "${SUBS_MODE:-append}" != "replace" ]; then
    # Word mode wants real word times. The forced aligner was started in §3.5 on the trimmed
    # narration and has been running under the encode; its token times are card-relative, so the
    # offset handed to word-cues.py is this card's absolute speech start (CS + pre-roll).
    ALIGNJ=""
    if { [ "$SUB_MODE" = "word" ] || [ "$SUB_MODE" = "phrase" ]; } && [ "$MUTE" -eq 0 ]; then
      if [ -n "$ALIGN_PID" ]; then
        wait "$ALIGN_PID" \
          && [ -s "work/align/s$IDX.json" ] && ALIGNJ="work/align/s$IDX.json" \
          || { say "⚠ card $IDX: forced aligner failed (work/align/s$IDX.log) — word cues fall back to char-count proportion"; WARN=1; }
        ALIGN_PID=""   # reaped — the EXIT trap must not signal a reused pid
      else
        say "⚠ card $IDX: no forced aligner at $QWEN3_ASR_BIN — word cues fall back to char-count proportion (uv tool install --python 3.12 \"mlx-qwen3-asr[aligner]\")"; WARN=1
      fi
    fi
    ACTED_STARTS=(); ACTED_ENDS=()
    if [ -n "${ACTED_INTERVALS:-}" ]; then
      # Caption only the measured speech, not its anticipation or reaction silence.
      COMPOSED_CUES=$(node - "$ACTED_INTERVALS" "$M" "$L" <<'JS'
const [encoded,count,duration]=process.argv.slice(2);
const intervals=JSON.parse(encoded);
if(intervals.length!==Number(count))throw Error('Verified speech intervals differ from subtitle groups');
let previousEnd=0;
for(const interval of intervals){
  const {speechStartSeconds:start,speechEndSeconds:end}=interval;
  if(!Number.isFinite(start)||!Number.isFinite(end)||start<previousEnd||end<=start||end>Number(duration)+0.001)throw Error('Invalid composed speech subtitle interval');
  console.log(start+'\t'+end);previousEnd=end;
}
JS
      )
      while IFS=$'\t' read -r SPEECH_START SPEECH_END; do
        ACTED_STARTS+=("$SPEECH_START"); ACTED_ENDS+=("$SPEECH_END")
      done <<< "$COMPOSED_CUES"
    fi
    for ((j=0; j<M; j++)); do
      if [ -n "${ACTED_INTERVALS:-}" ]; then
        ST=$(awk -v cs="$CS" -v p="$CPRE" -v s="${ACTED_STARTS[$j]}" 'BEGIN{printf "%.3f",cs+p+s}')
        EN=$(awk -v cs="$CS" -v p="$CPRE" -v e="${ACTED_ENDS[$j]}" 'BEGIN{printf "%.3f",cs+p+e}')
      else
      if [ "$j" -eq 0 ]; then ST=$(awk -v cs="$CS" -v p="$CPRE" 'BEGIN{s=p-0.15; if(s<0)s=0; printf "%.3f", cs+s}')
      else ST=$(awk -v cs="$CS" -v p="$CPRE" -v b="${BARR[$((j-1))]}" 'BEGIN{printf "%.3f", cs+p+b}'); fi
      if [ "$j" -lt $((M-1)) ]; then EN=$(awk -v cs="$CS" -v p="$CPRE" -v b="${BARR[$j]}" 'BEGIN{printf "%.3f", cs+p+b-0.06}')
      else EN=$(awk -v cs="$CS" -v p="$CPRE" -v l="$L" -v d="$D" 'BEGIN{e=p+l+0.45; if(e>d)e=d; printf "%.3f", cs+e}'); fi
      fi
      TXT=$(printf '%s' "${SARR[$j]}" | sed 's/[{}\\]//g')
      if [ -n "$TXT" ]; then
        # Bound each format's final tick against integer frames. ST/EN and the
        # detected speech windows stay unchanged for word/phrase alignment.
        AUTO_TIMES=$(autotimes "$ST" "$EN") || { say "✗ card $IDX seg $j: automatic subtitle clock failed"; exit 1; }
        IFS=$'\t' read -r SRT_ST SRT_EN ASS_ST ASS_EN <<< "$AUTO_TIMES"
        if [ "$SUB_MODE" = "word" ] || [ "$SUB_MODE" = "phrase" ]; then
          # One 어절 per cue (word) or one short line of a few 어절 (phrase), hard swaps, no fade. The speech window is the sentence's real
          # voice span: a detected boundary is the END of the pause (the next sentence's first
          # sound), so the window closes at that pause's START — the silin line whose end is
          # the boundary. A proportional-fallback boundary has no pause and stays as it is.
          if [ -n "${ACTED_INTERVALS:-}" ]; then
            SPS="$ST"; SPE="$EN"
          else
          if [ "$j" -eq 0 ]; then PB=0; else PB="${BARR[$((j-1))]}"; fi
          SPS=$(awk -v cs="$CS" -v p="$CPRE" -v b="$PB" 'BEGIN{printf "%.3f", cs+p+b}')
          if [ "$j" -lt $((M-1)) ]; then
            SPE=$(awk -v cs="$CS" -v p="$CPRE" -v b="${BARR[$j]}" 'BEGIN{e=b} FILENAME!="" && ($2-b)<0.002 && ($2-b)>-0.002 {e=$1} END{printf "%.3f", cs+p+e}' "work/silin$IDX.txt" 2>/dev/null \
                  || awk -v cs="$CS" -v p="$CPRE" -v b="${BARR[$j]}" 'BEGIN{printf "%.3f", cs+p+b}')
          else SPE=$(awk -v cs="$CS" -v p="$CPRE" -v l="$L" 'BEGIN{printf "%.3f", cs+p+l}'); fi
          fi
          AOFF=$(awk -v cs="$CS" -v p="$CPRE" 'BEGIN{printf "%.3f", cs+p}')
          python3 "$HERE/word-cues.py" "$ST" "$EN" "$SPS" "$SPE" "$SUB_WORD_MIN" "$TXT" ${ALIGNJ:+--align "$ALIGNJ" --offset "$AOFF" --tts "${TARR[$j]}"} $PHRASE_ARG ${SUB_ACCENT:+--accent "$SUB_ACCENT" --accent-words "$SUB_ACCENT_WORDS"} |
            while IFS=$'\t' read -r WS WE WT; do
              case "$WS" in \#*) say "· card $IDX seg $j words: ${WS#\# }"; continue;; esac
              WORD_TIMES=$(autotimes "$WS" "$WE") || { say "✗ card $IDX seg $j: automatic word subtitle clock failed"; exit 1; }
              IFS=$'\t' read -r _ _ WORD_ST WORD_EN <<< "$WORD_TIMES"
              printf 'Dialogue: 0,%s,%s,%s,,0,0,0,,%s\n' "$WORD_ST" "$WORD_EN" "$WSTYLE" "$WT" >> work/subs.body
            done
        else
          printf 'Dialogue: 0,%s,%s,Sub,,0,0,0,,{\\fad(160,120)}%s\n' "$ASS_ST" "$ASS_EN" "$TXT" >> work/subs.body
        fi
        # Print the SRT from the same ST/EN/TXT — ASS and SRT sidecars share one source, so they can't drift apart.
        # The fade tag ({\fad}) is ASS-only, so it's dropped (SRT doesn't know formatting tags).
        SRTN=$((SRTN+1))
        printf '%d\n%s --> %s\n%s\n\n' "$SRTN" "$SRT_ST" "$SRT_EN" "$TXT" >> work/subs.srtbody
      fi
    done
    fi # automatic cues; an explicit replacement owns both subtitle outputs
    # File subtitles (subs=) — shifts seconds measured from the card start onto absolute time. It skips
    # boundary detection, so it's for subtitles whose times are already known, like a transcript.
    # An end past the card duration is clipped to the card end.
    if [ -n "$SUBSF" ]; then
      NSF=0
      while IFS=$'\t' read -r FS FE FT; do
        [ -z "${FS:-}" ] && continue
        case "$FS" in \#*) continue;; esac
        FT=$(printf '%s' "${FT:-}" | sed 's/[{}\\]//g')
        [ -n "$FT" ] || continue
        if [ "${SUBS_MODE:-append}" = "replace" ]; then ST="$FS"; EN="$FE"
        else
          ST=$(awk -v cs="$CS" -v s="$FS" 'BEGIN{if(s<0)s=0; printf "%.3f", cs+s}')
          EN=$(awk -v cs="$CS" -v e="$FE" -v d="$D" 'BEGIN{if(e>d)e=d; printf "%.3f", cs+e}')
        fi
        awk -v s="$ST" -v e="$EN" 'BEGIN{exit !(e>s)}' || continue
        if [ "${SUBS_MODE:-append}" != "replace" ] && { [ "$SUB_MODE" = "word" ] || [ "$SUB_MODE" = "phrase" ]; }; then
          python3 "$HERE/word-cues.py" "$ST" "$EN" "$ST" "$EN" "$SUB_WORD_MIN" "$FT" $PHRASE_ARG ${SUB_ACCENT:+--accent "$SUB_ACCENT" --accent-words "$SUB_ACCENT_WORDS"} |
            while IFS=$'\t' read -r WS WE WT; do
              case "$WS" in \#*) continue;; esac
              printf 'Dialogue: 0,%s,%s,%s,,0,0,0,,%s\n' "$(asstime "$WS")" "$(asstime "$WE")" "$WSTYLE" "$WT" >> work/subs.body
            done
        else
          printf 'Dialogue: 0,%s,%s,Sub,,0,0,0,,{\\fad(160,120)}%s\n' "$(asstime "$ST")" "$(asstime "$EN")" "$FT" >> work/subs.body
        fi
        SRTN=$((SRTN+1)); NSF=$((NSF+1))
        printf '%d\n%s --> %s\n%s\n\n' "$SRTN" "$(srttime "$ST")" "$(srttime "$EN")" "$FT" >> work/subs.srtbody
      done < "$SUBSF"
      say "· card $IDX file subtitles ${NSF} lines ($SUBSF)"
    fi
  fi

  echo "$IDX" >> work/order.txt
  TOTF=$((TOTF + FRAMES))
  say "$(printf 'card %s | %s segs | boundary %s | %s chars | %s chars/s | x%s | %s chars/s | %.2fs | %ss | %sf | zoom:%s' \
        "$IDX" "$M" "$BMETHOD" "$C" "$R0" "$F" "$R" "$L" "$D" "$FRAMES" "$ZD")"
  # Non-ASCII glued right after a variable gets absorbed into the name — braces are mandatory
  if [ "$GROUPED" = 1 ]; then
    say "  └ direct video groups ${MV}"
  elif [ "$MV" -gt 1 ]; then
    say "  └ reveal ${MV} states"
    while IFS= read -r line; do say "$line"; done < "work/rt$IDX.txt"
  fi
done 3< cards.resolved.tsv

# ── 9.0) chapters.txt — only when chapters.tsv exists
#   The input has 2 columns: `chapter-first-card-idx<TAB>chapter-title`. Times come from card absolute
#   time (cumulative frames/FPS), so nobody has to count mm:ss by hand. Absent = today's behavior
#   (the file isn't created).
#
#   **It rounds down.** A chapter boundary sits in the pause between sentences, so a timestamp slightly
#   ahead of the real start lands the viewer in the pause, while slightly behind clips the first word.
#   splice rounds up instead, because it protects something different — keeping the marker out of the
#   inserted clip's range, which only rounding up guarantees (shifted time ≥ clip end).
if [ -n "$CHAPTSV" ] && [ -s work/chapstart.tsv ]; then
  # The gap has to clear 10s **after** §7.5 divides it by SPEED, so on this timeline it needs 10*SPEED.
  CHAP_GAP=$(awk -v f="$SPEED" 'BEGIN{printf "%.2f", 10 * f}')
  awk -F'\t' -v fps="$FPS" -v gap="$CHAP_GAP" -v f="$SPEED" '
    function ts(v,   h, m, s) { s = int(v); m = int(s/60); s -= m*60; h = int(m/60); m -= h*60;
      return h ? sprintf("%d:%02d:%02d", h, m, s) : sprintf("%02d:%02d", m, s) }
    { sec = int($1 / fps); printf "%s\t%s\n", ts(sec), $2; secs[NR] = sec; n = NR }
    END {
      bad = 0
      if (secs[1] != 0) { printf "✗ the first chapter is %s — it has to be 00:00\n", ts(secs[1]) > "/dev/stderr"; bad = 1 }
      if (n < 3) { printf "✗ %d chapters — YouTube requires at least 3\n", n > "/dev/stderr"; bad = 1 }
      for (i = 2; i <= n; i++) if (secs[i] - secs[i-1] < gap) {
        printf "✗ %s → %s is %ds apart — under the %.0fs minimum (10s after the x%.2f speed pass)\n",
               ts(secs[i-1]), ts(secs[i]), secs[i]-secs[i-1], gap, f > "/dev/stderr"; bad = 1 }
      exit bad
    }' work/chapstart.tsv > chapters.txt || {
      say "✗ chapters.tsv breaks YouTube's chapter requirements — fix the items above"
      rm -f chapters.txt; exit 1; }
  say "── chapters: $(wc -l < chapters.txt | tr -d ' ') → chapters.txt"
fi

# ── 9) Main-part concat + drift assertion
: > work/list.txt
while read -r i; do
  # MP4 edit lists can round down at the default 1kHz movie timescale. Anchor
  # each next card to the declared frame clock instead of that shortened header.
  CFRAMES=$(awk -F'\t' -v i="$i" '$1==i{print $3; exit}' work/edit-timeline.tsv)
  case "$CFRAMES" in ''|*[!0-9]*|0) say "✗ missing frame count for card $i — build stopped"; exit 1;; esac
  printf "file 'v%s.mp4'\nduration %s\n" "$i" \
    "$(awk -v n="$CFRAMES" -v fps="$FPS" 'BEGIN{printf "%.9f", n/fps}')" >> work/list.txt
done < work/order.txt
# Keep the output edit list on the same 48kHz sample grid as the narration.
ffmpeg -y -v error -f concat -safe 0 -i work/list.txt -c copy -movie_timescale 48000 work/video.mp4

INPUTS=(); FC=""
K=0
while read -r i; do INPUTS+=(-i "work/n$i.wav"); FC+="[$K:a]"; K=$((K+1)); done < work/order.txt
ffmpeg -y -v error "${INPUTS[@]}" -filter_complex "${FC}concat=n=$K:v=0:a=1[vo]" \
  -map "[vo]" -ar 48000 -ac "${AC:-1}" work/narration.wav

VT=$(ffprobe -v error -show_entries format=duration -of csv=p=0 work/video.mp4)
NT=$(ffprobe -v error -show_entries format=duration -of csv=p=0 work/narration.wav)
DRIFT=$(awk -v a="$VT" -v b="$NT" 'BEGIN{d=a-b; if(d<0)d=-d; printf "%.4f", d}')
say "── main part: video ${VT}s / narration ${NT}s / drift ${DRIFT}s"
awk -v d="$DRIFT" 'BEGIN{exit !(d<=0.002)}' || { say "✗ drift over the 2ms tolerance — build stopped"; exit 1; }

# ── 9.5) The music bed and explicit silent-film branch.
# SILENT=1 is an explicit silent-film mix, not a loudness normalization target.
rm -f work/music-timeline-resolved.json work/scored-primary.wav work/music-passage-mix.json
if [ "${SILENT:-0}" = "1" ]; then
  node "$HERE/silent-plan.js" "$STORYBOARD/scenes.js"
  [ "$OUTRO" = "0" ] || { say "SILENT=1 requires OUTRO=0"; exit 1; }
  for PLAN in bgm.tsv sfx.tsv amb.tsv; do
    if [ -f "$PLAN" ] && awk 'NF && $0 !~ /^#/ {found=1} END {exit !found}' "$PLAN"; then
      say "SILENT=1 conflicts with authored sound plan $PLAN"; exit 1
    fi
  done
  bash "$HERE/silent-mix.sh" work/narration.wav work/mix.wav "${PWD}/bgm.wav"
  say "── explicit silent mix: zero-valued narration, no music/effects, no loudness score"
else
node "$HERE/h3-music-mix.js" "$FPS" "$IMPLICIT_BED"
# The music bed — conditioned, cue-sequenced, seam-free, exactly as long as the feature.
#   The old mix multiplied whatever file the channel handed over by a fixed 0.28, so the gap
#   between the voice and the music was whatever that file happened to be: across 11 episodes the
#   source beds measured -4.2 to +1.0 dBTP. Here the speech is measured first and the bed is set
#   a stated number of LU under it, which is what makes the gap a decision instead of an accident.
#   Why the speech is the reference and not a fixed LUFS: the final loudnorm rescales the whole
#   mix anyway, so only the distance between the two survives to the listener.
SPEECH_I=$(ffmpeg -hide_banner -nostats -i work/narration.wav -af loudnorm=print_format=json -f null - 2>&1 \
  | tr -d ' \t"' | awk -F: '$1=="input_i"{gsub(/,/,"",$2); print $2}')
# A silent primary track is valid for an audience cue. It cannot be the gain reference:
# -inf minus any separation would mute every otherwise audible effect.
MIX_REFERENCE_I=$SPEECH_I
if [ "$SPEECH_I" = "-inf" ]; then
  MIX_REFERENCE_I=-16
  say "── primary audio is silent; effects/ambience use a -16 LUFS mix reference (not measured speech)"
else
  case "$SPEECH_I" in ''|*[!0-9.+-]*) say "✗ cannot measure primary audio"; exit 1;; esac
fi
BED_I=$(awk -v s="$MIX_REFERENCE_I" -v d="$BGM_SEP" 'BEGIN{printf "%.2f", s-d}')
FRONT_I=$(awk -v s="$MIX_REFERENCE_I" -v d="$BGM_FRONT_SEP" 'BEGIN{printf "%.2f", s-d}')

if [ "$MUSIC_TIMELINE" = "1" ]; then
  # Picture editing is complete: anchors use actual frame counts, never draft lengths.
  #   Each span is measured against the speech before ducking; one past BGM_SEP_MAX is reported, never refused.
  node "$HERE/music-timeline.js" music-timeline.json work/edit-timeline.tsv "$FPS" "$NT" "$BED_I" work/bed.wav "$MIX_REFERENCE_I" "$BGM_SEP_MAX" "$FRONT_I" > work/music-timeline.log \
    || { cat work/music-timeline.log; say "✗ the music timeline failed to render"; exit 1; }
  while IFS= read -r L; do say "$L"; case "$L" in "⚠"*) WARN=1;; esac; done < work/music-timeline.log
elif [ "$IMPLICIT_BED" = silent ]; then
  ffmpeg -y -v error -f lavfi -i anullsrc=r=48000:cl=stereo -t "$NT" work/bed.wav
  say "── selected H3 music settings bypass the implicit bed"
else
: > work/bgmcue.list
if [ -f bgm.tsv ]; then
  while IFS=$'\t' read -r CI CF || [ -n "${CI:-}" ]; do
    [ -z "${CI:-}" ] && continue
    CT=$(awk -F'\t' -v i="$CI" '$1==i{print $2; exit}' work/cardstart.tsv)
    [ -n "$CT" ] || { say "✗ bgm.tsv names card $CI, which isn't in this build"; exit 1; }
    printf '%s\t%s\n' "$CT" "$CF" >> work/bgmcue.list
  done < bgm.tsv
  sort -n -o work/bgmcue.list work/bgmcue.list
fi
# Something has to be playing at 0s. Without a cue on card 0 (t=0), bgm.wav opens the episode.
CUE0=$(head -1 work/bgmcue.list | cut -f1)
if [ -z "$CUE0" ] || ! awk -v s="$CUE0" 'BEGIN{exit !(s < 0.001)}'; then
  { printf '0.0000\tbgm.wav\n'; cat work/bgmcue.list; } > work/bgmcue.tmp
  mv work/bgmcue.tmp work/bgmcue.list
fi
say "── BGM bed: speech ${SPEECH_I} LUFS → bed ${BED_I} LUFS (${BGM_SEP} LU under) · $(wc -l < work/bgmcue.list | tr -d ' ') cue(s)"
awk -v d="$BGM_SEP" -v m="$BGM_SEP_MAX" 'BEGIN{exit !(d > m)}' \
  && { say "⚠ music the bed rests ${BGM_SEP} LU under the speech, past the ${BGM_SEP_MAX} LU quiet review line — listen for a bed that is lost"; WARN=1; }
"$HERE/bgm-bed.sh" work/bed.wav "$NT" "$BED_I" work/bgmcue.list > work/bed.log 2>&1 \
  || { cat work/bed.log; say "✗ the music bed failed to render"; exit 1; }
while IFS= read -r L; do say "$L"; done < work/bed.log
fi

# ── 10) BGM ducking mix with optional audience effects
FOUT=$(awk -v t="$NT" -v f="$BGM_FADE_OUT" 'BEGIN{s=t-f; if(s<0)s=0; printf "%.3f", s}')

# sfx_measure <file> [excerpt filters] — "<max momentary LUFS> <true peak dBTP>", or "" when
#   unreadable. One ebur128 pass; the momentary (400 ms) maximum is the number a one-shot is
#   heard at, where the integrated figure of a 0.8 s whoosh is mostly its own silence.
#   A one-shot shorter than the 400 ms window never fills it (a 0.25 s click measures -120.7),
#   so the file is padded with silence to a second first. The true peak is unchanged; the
#   momentary figure of a file under 400 ms reads 1–2 LU low because the window is part silence
#   (0.25 s sine -29.1 vs -27.1 sustained), which lands a short one-shot ~2 LU louder — fine.
sfx_measure() {
  ffmpeg -hide_banner -nostats -vn -i "$1" -af "${2:-}apad=whole_dur=1,ebur128=peak=true" -f null - 2>&1 \
    | awk 'BEGIN{m=-200; p=-200}
           { if (match($0, /M: *-?[0-9.]+/)) { v=substr($0, RSTART+2, RLENGTH-2)+0; if (v>m) m=v }
             if (match($0, /^ +Peak: *-?[0-9.]+/)) { sub(/^ +Peak: */, "", $0); p=$1+0 } }
           END{ if (m>-200) printf "%.1f %.1f\n", m, p }'
}

# Resolve post-only cues on the rendered frame clock. Other sound never enters this stem.
if [ "$AUDIENCE_PLAN" = 1 ]; then
  node "$HERE/audience-mix.js" resolve "$FPS" "$NT" > work/audience.list
fi

# 10a) SFX track — silence the length of the main part, with each effect delayed to its start time.
#      Why it's built separately instead of mixed into the narration: the ducking key (vo_key) must be
#      voice only. Put sfx in the key and the keyboard sound pushes the BGM down, making the music hiccup.
#      Each effect is measured and gained the way the bed is: its loudest 400 ms (max momentary,
#      EBU R128) lands SFX_SEP LU under the speech, pulled back further when its own true peak
#      would pass the bed's ceiling. Two effects from two prompts used to land 8 LU apart at the
#      same knob (bgm-scoring.md §effects); now the distance is the decision, the file is not.
render_sfx() {
  local list="$1" output="$2"
  SI=(-f lavfi -t "$NT" -i "anullsrc=r=48000:cl=mono"); SFC=""; SMIX="[0:a]"; SN2=1
  while IFS=$'\t' read -r ST SP SSEP LENGTH FADE SOURCE_SAMPLE ENTRANCE_SAMPLES; do
    SSEP=${SSEP:-$SFX_SEP}
    SFX_T=$(awk -v s="$MIX_REFERENCE_I" -v d="$SSEP" 'BEGIN{printf "%.2f", s-d}')
    SOURCE_TRIM=""; MEASURE_TRIM=""; IN_FADE=""
    if [ "${SOURCE_SAMPLE:-0}" != 0 ]; then
      SOURCE_TRIM="atrim=start_sample=$SOURCE_SAMPLE,asetpts=PTS-STARTPTS,"
    fi
    if [ "${ENTRANCE_SAMPLES:-0}" != 0 ]; then IN_FADE="afade=t=in:ns=$ENTRANCE_SAMPLES,"; fi
    if [ -n "${SOURCE_SAMPLE:-}" ]; then
      MEASURE_TRIM="aresample=48000,aformat=channel_layouts=mono,${SOURCE_TRIM}atrim=duration=$LENGTH,"
    fi
    read -r SM SPK <<< "$(sfx_measure "$SP" "$MEASURE_TRIM")"
    case "$SM" in ''|*[!0-9.+-]*) say "✗ sfx: could not measure $SP"; exit 1;; esac
    awk -v m="$SM" 'BEGIN{exit !(m > -60)}' || { say "✗ sfx: $SP is silent (max momentary ${SM} LUFS)"; exit 1; }
    SG=$(awk -v t="$SFX_T" -v m="$SM" -v pk="$SPK" -v c="${BGM_TP_CEIL:--1.0}" \
          'BEGIN{g=t-m; h=c-pk; if(g>h)g=h; printf "%.2f", g}')
    say "· sfx $(basename "$SP") @${ST}s: max momentary ${SM} LUFS / ${SPK} dBTP → ${SG} dB (${SSEP} LU under voice)"
    SI+=(-i "$SP")
    DELAY=$(awk -v s="$ST" 'BEGIN{printf "%d", s*1000}')
    SHAPE=""
    if [ -n "${LENGTH:-}" ]; then
      DELAY=$(awk -v s="$ST" 'BEGIN{printf "%.0fS", s*48000}')
      SHAPE="${SOURCE_TRIM}atrim=duration=$LENGTH,${IN_FADE}"
      if [ "${FADE:-0}" != 0 ]; then
        SHAPE+="afade=t=out:st=$(awk -v l="$LENGTH" -v f="$FADE" 'BEGIN{printf "%.9f",l-f}'):d=$FADE,"
      fi
    fi
    # adelay can emit leading silence without timestamps after a source trim.
    # Stamp every output sample before atrim so it retains the full delay.
    SFC+="[$SN2:a]aresample=48000,aformat=channel_layouts=mono,${SHAPE}volume=${SG}dB,adelay=${DELAY}:all=1,asetpts=N/SR/TB,atrim=0:$NT[x$SN2];"
    SMIX+="[x$SN2]"; SN2=$((SN2+1))
  done < "$list"
  ffmpeg -y -v error "${SI[@]}" -filter_complex \
    "${SFC}${SMIX}amix=inputs=$SN2:duration=first:normalize=0,apad,atrim=0:$NT[sx]" \
    -map "[sx]" -ac 1 -ar 48000 -c:a "${3:-pcm_s16le}" "$output"
}
if [ "$AUDIENCE_PLAN" = 1 ]; then
  render_sfx work/audience.list work/audience.wav pcm_f32le
fi

# 10a') Ambience — room tone under the voice, rendered by bgm-bed.sh like the music bed (measured,
#      gained to speech − AMB_SEP, self-looped with a crossfade) but never ducked.
#      Cue changes crossfade in a continuous ambience bed. A bed with a stop uses
#      hard cue boundaries so the room tone ends when the source clip begins.
AMBIN=""
if [ -n "$AMBTSV" ]; then
  # Slideshow renders are wrapped in MP4. The board distinguishes them from
  # source clips, while the input still list covers legacy direct-image cards.
  node - "$STORYBOARD/scenes.js" "$HERE" <<'JS' > work/ambience-allowed.txt
const fs = require('node:fs');
const [board, here] = process.argv.slice(2);
const { evaluateWindowScript } = require(here + '/../../_shared/scenes-vm.js');
const { hasClipSound } = require(here + '/sound-mix-contract.js');
const { SCENES } = evaluateWindowScript(fs.readFileSync(board, 'utf8'), { filename: board });
const stills = new Set(fs.readFileSync('stillcards.txt', 'utf8').trim().split('\n'));
SCENES.forEach((shot, index) => {
  const stillCamera = shot.shot?.render?.mode === 'still_camera' || shot.render?.mode === 'still_camera';
  if (!hasClipSound(shot) && (shot.visual?.slide || stillCamera || stills.has(String(index)))) {
    console.log(index);
  }
});
JS
  # End a loop when its next card has a source clip. A later still needs its own cue.
  awk -F'\t' 'BEGIN{OFS="\t"}
    FILENAME==ARGV[1] {still[$1]=1; next}
    FILENAME==ARGV[2] {if ($1!="") cue[$1]=$2; next}
    {
      card=$1; seen[card]=1
      if (!(card in still)) {
        if (active) print card,$2,"-"
        active=0
      } else if (card in cue) {
        print card,$2,cue[card]
        active=(cue[card]!="-")
      }
    }
    END {for (card in cue) if (!(card in seen)) {
      print "amb.tsv names card " card ", which is not in this build" > "/dev/stderr"
      bad=1
    } exit bad}' work/ambience-allowed.txt "$AMBTSV" work/cardstart.tsv > work/ambience-cards.tsv
  : > work/ambcue.list
  while IFS=$'\t' read -r CI CT CF; do
    [ "$CF" = "-" ] || [ -f "$CF" ] || { say "✗ amb.tsv card $CI: ambience file missing — $CF"; exit 1; }
    printf '%s\t%s\n' "$CT" "$CF" >> work/ambcue.list
  done < work/ambience-cards.tsv
  if grep -qv $'\t-$' work/ambcue.list; then
    CUE0=$(head -1 work/ambcue.list | cut -f1)
    if ! awk -v s="$CUE0" 'BEGIN{exit !(s < 0.001)}'; then
      { printf '0.0000\t-\n'; cat work/ambcue.list; } > work/ambcue.tmp; mv work/ambcue.tmp work/ambcue.list
    fi
    AMB_I=$(awk -v s="$MIX_REFERENCE_I" -v d="$AMB_SEP" 'BEGIN{printf "%.2f", s-d}')
    AMB_CUE_XF="$BGM_CUE_XF"
    if grep -q $'\t-$' work/ambcue.list; then AMB_CUE_XF=0; fi
    BGM_CUE_XF="$AMB_CUE_XF" BED_LOOP_OK=1 "$HERE/bgm-bed.sh" work/amb.wav "$NT" "$AMB_I" work/ambcue.list > work/amb.log 2>&1 \
      || { cat work/amb.log; say "✗ the ambience bed failed to render"; exit 1; }
    while IFS= read -r L; do say "$L"; done < work/amb.log
    AMBIN="-i work/amb.wav"
    say "── ambience: $(grep -cv $'\t-$' work/ambcue.list) cue(s) at ${AMB_I} LUFS (${AMB_SEP} LU under speech), not ducked"
  fi
fi

# 10b) BGM mute — multiply a gate in per window. A hard cut makes the music stop dead, so there's a
#      ${BGM_GATE_R}s ramp. gate = max(falling slope, rising slope) — 1 outside the window, 0 inside.
BGMGATE=""
MUSICGAIN=""
if [ "${MUSIC_TIMELINE:-0}" != "1" ] && [ -s work/music-gain.list ]; then
  MUSICGAIN=$(node "$HERE/sound-mix-contract.js" work/music-gain.list)
fi
# Advance only the detector; voice and picture keep their original timestamps.
DUCKKEY=""
if awk -v m="$DUCK_LOOKAHEAD" 'BEGIN{exit !(m > 0)}'; then
  DUCKKEY="atrim=start=$(awk -v m="$DUCK_LOOKAHEAD" 'BEGIN{print m/1000}'),asetpts=PTS-STARTPTS,apad,"
fi
if [ -s work/bgmgate.list ]; then
  BGMGATE=$(awk -F'\t' -v r="$BGM_GATE_R" '
    {if(r==0) printf "%snot(between(t\\,%s\\,%s))", (NR>1?"*":""), $1, $2;
     else printf "%smax(min(1\\,max(0\\,(%s-t)/%s))\\,min(1\\,max(0\\,(t-%s)/%s)))", (NR>1?"*":""), $1, r, $2, r}' work/bgmgate.list)
  BGMGATE=",volume=eval=frame:volume='$BGMGATE'"
  say "── BGM mute $(wc -l < work/bgmgate.list | tr -d ' ') windows (ramp ${BGM_GATE_R}s)"
fi

# 10b') Hook attenuation — the bed sits BGM_HOOK_LU further down while card 0 (the hook) runs and
#      ramps back to the resting level over BGM_HOOK_R from the start of card 1. The one sentence
#      that decides whether anyone stays gets the quietest bed in the episode (bgm-scoring.md §3).
#      A one-card build has no card 1 and gets no attenuation.
HOOKVOL=""
C1=$(awk -F'\t' '$1==1{print $2; exit}' work/cardstart.tsv)
if [ "${MUSIC_TIMELINE:-0}" != "1" ] && [ -n "$C1" ] && awk -v h="$BGM_HOOK_LU" -v r="$BGM_HOOK_R" 'BEGIN{exit !(h > 0 && r > 0)}'; then
  HOOKG=$(awk -v h="$BGM_HOOK_LU" 'BEGIN{printf "%.4f", 10^(-h/20)}')
  HOOKVOL=$(awk -v g="$HOOKG" -v c="$C1" -v r="$BGM_HOOK_R" \
    'BEGIN{printf "volume=eval=frame:volume='"'"'if(lt(t\\,%s)\\,%s\\,if(lt(t\\,%s+%s)\\,%s+(1-%s)*(t-%s)/%s\\,1))'"'"',", c, g, c, r, g, g, c, r}')
  say "── BGM hook: card 0 sits ${BGM_HOOK_LU} LU further down until ${C1}s, back over ${BGM_HOOK_R}s"
fi
# 10b'') Bed EQ — a scoop at 250 Hz (mud under the voice) and 2.5 kHz (consonants). Off by default;
#      the only evidence-grade lever is the level, and this one is settled by an A/B in our own mix.
BEDEQ=""
if awk -v e="$BGM_EQ" 'BEGIN{exit !(e > 0)}'; then
  BEDEQ="equalizer=f=250:t=q:w=1.0:g=-${BGM_EQ},equalizer=f=2500:t=q:w=1.0:g=-${BGM_EQ},"
  say "── BGM eq: -${BGM_EQ} dB at 250 Hz and 2.5 kHz"
fi

FADEOUT=""
if awk -v f="$BGM_FADE_OUT" 'BEGIN{exit !(f > 0)}'; then
  FADEOUT="afade=t=out:st=$FOUT:d=$BGM_FADE_OUT,"
fi
MUSICFADEIN="afade=t=in:st=0:d=1.2,"
MUSICFADEOUT="$FADEOUT"
# Explicit spans own their entrances/exits; the room-tone lane keeps its existing fades.
if [ "${MUSIC_TIMELINE:-0}" = "1" ]; then MUSICFADEIN=""; MUSICFADEOUT=""; fi
if [ -n "$AMBIN" ]; then
  AMBLEG="[2:a]aformat=channel_layouts=stereo,afade=t=in:st=0:d=1.2,${FADEOUT}anull[amb];"
  FINALMIX="[vo_raw][duck][amb]amix=inputs=3:duration=first:dropout_transition=0"
else
  AMBLEG=""; FINALMIX="[vo_raw][duck]amix=inputs=2:duration=first:dropout_transition=0"
fi
#      The bed arrives already gained and already the right length, so this stage only shapes it:
#      head and tail fades, the gate windows, then ducking. bed-ducked.wav is tapped off for the
#      separation check below — measuring it after the amix would be measuring the voice too.
MASTER="loudnorm=I=$FINAL_LUFS:TP=$FINAL_TP:LRA=$FINAL_LRA,aresample=48000"
MIX_PATH=work/mix.wav; MIX_CODEC=pcm_s16le
# A joined film keeps the balance somebody listened to: one gain and a peak limiter below, not loudnorm, which lifts quiet shots.
if [ -n "${JOINED:-}" ]; then MASTER=anull; MIX_PATH=work/premaster.wav; MIX_CODEC=pcm_f32le; fi
if [ "$AUDIENCE_PLAN" = 1 ] || [ "$AUDIENCE_COMPARE" = 1 ] || [ "$MUSIC_COMPARE" = 1 ]; then
  MASTER=anull; MIX_PATH=work/audience-base.wav; MIX_CODEC=pcm_f32le
fi
SCOREIN=""
VOICELEGS="[0:a]aformat=channel_layouts=stereo,asplit=2[vo_detect][vo_raw]"
if [ -f work/scored-primary.wav ]; then
  SCOREIN="-i work/scored-primary.wav"
  SCORE_INDEX=2; [ -z "$AMBIN" ] || SCORE_INDEX=3
  VOICELEGS="[0:a]aformat=channel_layouts=stereo[vo_detect];[${SCORE_INDEX}:a]anull[vo_raw]"
fi
# A joined film's sound is everything in the takes: steps, doors and room tone, not only lines. Keyed from all of it, the
# music ducks under a loud shot nobody speaks in. So the key is the sound of the shots that have a spoken line, which
# join-cut-videos writes beside the film. It still holds what else sounds in those shots. DUCK_KEY=whole keys from everything.
KEYIN=""; KEYFILE=""; KEYPAD=""
if [ -n "${JOINED:-}" ] && [ "${DUCK_KEY:-lines}" != whole ] && [ -f joined/key.wav ]; then
  # The meter's gate stays open while its key has been digital silence since the first sample, which this key is until
  # somebody speaks. The shift keeps the gate's detector above zero, 94 dB under its threshold.
  KEYFILE=joined/key.wav; KEYIN="-i $KEYFILE"; KEYPAD=",apad,dcshift=0.000001"
  KEY_INDEX=2; [ -z "$AMBIN" ] || KEY_INDEX=3; RAW_INDEX=0
  if [ -n "$SCOREIN" ]; then RAW_INDEX=$SCORE_INDEX; KEY_INDEX=$((KEY_INDEX + 1)); fi
  VOICELEGS="[${KEY_INDEX}:a]aformat=channel_layouts=stereo,apad[vo_detect];[${RAW_INDEX}:a]aformat=channel_layouts=stereo[vo_raw]"
  say "── ducking key: the sound of the shots with a spoken line (DUCK_KEY=whole keys from all of the film's sound)"
fi
ffmpeg -y -v error -i work/narration.wav -i work/bed.wav $AMBIN $SCOREIN $KEYIN -filter_complex "
  $VOICELEGS;
  [vo_detect]${DUCKKEY}anull[vo_key];
  $AMBLEG
  [1:a]atrim=0:$NT,asetpts=PTS-STARTPTS,${BEDEQ}${MUSICGAIN}
       ${MUSICFADEIN}${MUSICFADEOUT}${HOOKVOL}anull$BGMGATE[bgv];
  [bgv][vo_key]sidechaincompress=threshold=$DUCK_THRESHOLD:mix=$DUCK_MIX:ratio=$DUCK_RATIO:attack=$DUCK_ATTACK:release=$DUCK_RELEASE:makeup=1,
       asplit=2[duck][duckqa];
  ${FINALMIX},
       ${MASTER}[out]
" -map "[out]" -ac 2 -ar 48000 -c:a "$MIX_CODEC" "$MIX_PATH" \
  -map "[duckqa]" -ac 2 -ar 48000 -c:a pcm_f32le work/bed-ducked.wav

if [ "$MIX_PATH" = work/audience-base.wav ]; then
  # The final amix averages voice and music, plus ambience when present.
  DIVISOR=2; [ -z "$AMBIN" ] || DIVISOR=3
  if [ "$AUDIENCE_PLAN" = 1 ]; then
    ffmpeg -v error -y -i "$MIX_PATH" -i work/audience.wav -filter_complex \
      "[1:a]aformat=channel_layouts=stereo,volume=1/$DIVISOR[a];[0:a][a]amix=inputs=2:duration=first:normalize=0" \
      -c:a pcm_f32le work/audience-on.wav
  else
    cp "$MIX_PATH" work/audience-on.wav
  fi
  if [ "$MUSIC_COMPARE" = 1 ]; then
    # Undo only the post-duck score contribution before either preview is mastered.
    ffmpeg -v error -y -i work/audience-on.wav -i work/bed-ducked.wav -filter_complex \
      "[1:a]volume=-1/$DIVISOR[inv];[0:a][inv]amix=inputs=2:duration=first:normalize=0" -c:a pcm_f32le work/music-off.wav
  fi
  if [ -n "${JOINED:-}" ]; then MIX_PATH=work/audience-on.wav
  else ffmpeg -v error -y -i work/audience-on.wav -af "loudnorm=I=$FINAL_LUFS:TP=$FINAL_TP:LRA=$FINAL_LRA,aresample=48000" work/mix.wav; fi
fi

# 10c) Voice-to-bed separation — the one number that says whether the music is sitting under the
#      voice or next to it. Listening tests put the preferred commentary-over-music distance at
#      10 LU or more and treat 4 LU as the floor where speech stops being comfortably above the
#      background (bgm-scoring.md §1). Those tests compare the two while the voice is up, so the
#      reading that decides is taken with the ducked bed gated by the voice — a sidechain gate
#      on the same key and threshold the ducker uses, which leaves only the bed under speech for
#      the R128 gate to integrate. The whole-timeline figure is kept for the log: it has the
#      un-ducked gaps in it, so it reads lower, and the distance between the two is how much
#      the bed rises between sentences.
measure_i() {   # measure_i <file> [filter_complex-with-loudnorm] — integrated LUFS, or "" when unreadable
  local V
  if [ $# -gt 1 ]; then
    V=$(ffmpeg -hide_banner -nostats -i "$1" -i "${KEYFILE:-work/narration.wav}" -filter_complex "$2" -f null - 2>&1 \
      | tr -d ' \t"' | awk -F: '$1=="input_i"{gsub(/,/,"",$2); print $2}')
  else
    V=$(ffmpeg -hide_banner -nostats -i "$1" -af loudnorm=print_format=json -f null - 2>&1 \
      | tr -d ' \t"' | awk -F: '$1=="input_i"{gsub(/,/,"",$2); print $2}')
  fi
  case "$V" in -inf) echo "-inf";; ''|*[!0-9.+-]*) echo "";; *) echo "$V";; esac
}
if [ -n "${JOINED:-}" ]; then
  ffmpeg -v error -y -i "$MIX_PATH" -af "volume=$(awk -v l="$FINAL_LUFS" -v i="$(measure_i "$MIX_PATH")" 'BEGIN{print (i ~ /^-?[0-9]/) ? l-i : 0}')dB,alimiter=limit=$(awk -v t="$FINAL_TP" 'BEGIN{print 10^((t-1)/20)}'):level=false,aresample=48000" work/mix.wav
fi
BED_D=$(measure_i work/bed-ducked.wav)
BED_S=$(measure_i work/bed-ducked.wav \
  "[1:a]aformat=channel_layouts=stereo${KEYPAD}[k];[0:a][k]sidechaingate=threshold=$DUCK_THRESHOLD:ratio=9000:range=0:attack=1:release=50,loudnorm=print_format=json")
if [ "$BED_D" = "-inf" ] || [ "$SPEECH_I" = "-inf" ]; then
  say "── voice-to-bed separation not applicable: primary audio or ducked bed is silent"
elif [ -n "$KEYFILE" ] && [ "$BED_S" = "-inf" ]; then
  # No music while the key is over the ducking threshold. Either none plays in a spoken shot, or it plays under lines too
  # quiet to open the ducker: the same gate at 80 dB under full scale tells the two apart.
  BED_Q=$(measure_i work/bed-ducked.wav \
    "[1:a]aformat=channel_layouts=stereo${KEYPAD}[k];[0:a][k]sidechaingate=threshold=0.0001:ratio=9000:range=0:attack=1:release=50,loudnorm=print_format=json")
  if [ "$BED_Q" = "-inf" ]; then
    say "── voice-to-bed separation not applicable: no music plays in a shot with a spoken line (ducked bed ${BED_D} LUFS across the whole timeline)"
  else
    say "⚠ music plays in shots with a spoken line (${BED_Q:-unread} LUFS there) whose sound never reaches the ducking threshold ($DUCK_THRESHOLD): the ducker does not fire — listen for masked lines, lower DUCK_THRESHOLD or the span's gain"
    WARN=1
  fi
else
[ -n "$BED_D" ] || { say "✗ cannot measure the ducked bed"; exit 1; }
SEP=$(awk -v s="$SPEECH_I" -v b="$BED_D" 'BEGIN{printf "%.1f", s-b}')
if [ -n "$BED_S" ] && [ "$BED_S" != "-inf" ]; then
  SEP_S=$(awk -v s="$SPEECH_I" -v b="$BED_S" 'BEGIN{printf "%.1f", s-b}')
  DEPTH=$(awk -v v="$SEP_S" -v d="$BGM_SEP" 'BEGIN{printf "%.1f", v-d}')
  say "── voice-to-bed separation ${SEP_S} LU while the voice is up (bed ${BED_S} LUFS, ducking depth ≈ ${DEPTH} LU) · ${SEP} LU across the whole timeline (speech ${SPEECH_I} / ducked bed ${BED_D})"
else
  # The gate never opened — no readable speech in the key. Fall back to the whole-timeline reading.
  SEP_S=$SEP
  say "── voice-to-bed separation ${SEP} LU across the whole timeline (speech ${SPEECH_I} / ducked bed ${BED_D}) — no speech-gated reading, the voice key stayed under the gate"
fi
if awk -v v="$SEP_S" -v m="$BGM_SEP_MIN" 'BEGIN{exit !(v < m)}'; then
  say "⚠ separation ${SEP_S} LU is under the ${BGM_SEP_MIN} LU review threshold — listen for masked speech"
  WARN=1
elif awk -v v="$SEP_S" -v d="$BGM_SEP" 'BEGIN{exit !(v < d + 1)}'; then
  # Ducking can only widen the gap, so a speech-gated reading at the resting distance means the
  # sidechain never fired — the key went silent, or the bed reached the mix around it.
  say "⚠ separation ${SEP_S} LU under speech is no wider than the ${BGM_SEP} LU resting distance — the ducking isn't firing"
  WARN=1
fi
fi

fi

if [ "$MUSIC_COMPARE" = 1 ]; then
  if [ "${SILENT:-0}" = 1 ]; then
    cp work/mix.wav work/music-off.wav; cp work/mix.wav work/audience-on.wav
  fi
  if [ -f work/music-timeline-resolved.json ] && [ "${SILENT:-0}" != 1 ]; then
    node "$HERE/music-timeline.js" --passage-mix "$STORYBOARD/scenes.js"
  fi
  node "$HERE/audience-mix.js" compare-music "$FPS" "$NT" "$STORYBOARD/scenes.js" "$FROM_SHOT" "$TO_SHOT"
fi

if [ "$AUDIENCE_COMPARE" = 1 ]; then
  if [ "${SILENT:-0}" = 1 ]; then
    cp work/mix.wav work/audience-base.wav; cp work/mix.wav work/audience-on.wav
  fi
  node "$HERE/audience-mix.js" compare "$FPS" "$NT" "$STORYBOARD/scenes.js" "$FROM_SHOT" "$TO_SHOT"
fi

# ── 11) ASS subtitle file — band y≈1380~1560 (a contract with the template's bottom safe zone,
#      above the IG caption zone)
#      Left and right margins are symmetric (250) — asymmetric ones push center-aligned subtitles off
#      the screen's center (measured 60px); at 168 a long single line crosses the action bar's start
#      line x≈890 (measured 907px); at 200 the clearance drops to 39~61px, the smallest of any screen
#      element — 250 puts it in the same clearance band as the list and hero
if [ "$SUB" = "1" ] && [ -s work/subs.body ]; then
  {
    printf "[Script Info]\nScriptType: v4.00+\nPlayResX: ${W}\nPlayResY: ${H}\nWrapStyle: 0\nScaledBorderAndShadow: yes\n\n"
    printf '[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n'
    printf "Style: Word,%s,${SUB_WORD_SIZE},&H00FFFFFF,&H00FFFFFF,&H00281810,&H78000000,-1,0,0,0,100,100,0,0,1,${SUB_OUT},${SUB_SHA},2,${SUB_ML},${SUB_MR},${SUB_WORD_MV},1\n" "$SUB_FONT"
    printf "Style: Phrase,%s,${SUB_PHRASE_SIZE},&H00FFFFFF,&H00FFFFFF,&H00281810,&H78000000,-1,0,0,0,100,100,0,0,1,${SUB_PHRASE_OUT},${SUB_SHA},2,${SUB_PHRASE_ML},${SUB_PHRASE_MR},${SUB_PHRASE_MV},1\n" "$SUB_FONT"
    printf "Style: Sub,%s,${SUB_SIZE},&H00FFFFFF,&H00FFFFFF,&H00281810,&H78000000,-1,0,0,0,100,100,0,0,1,${SUB_OUT},${SUB_SHA},2,${SUB_ML},${SUB_MR},${SUB_MV},1\n\n" "$SUB_FONT"
    printf '[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n'
    cat work/subs.body
  } > subs.ass
  # Publish SRT — line endings are CRLF (the original SubRip spec). Nobody has confirmed the platform
  # parsers accept LF, so this follows the spec. The one blank line at the end of the file marks the
  # last cue's end, so it stays.
  awk '{printf "%s\r\n", $0}' work/subs.srtbody > subs.srt
  ASSN=$(grep -c '^Dialogue:' work/subs.body || true)
  say "── subtitles: ${SRTN} lines in subs.srt · ${ASSN} sidecar cues (${SUB_MODE} mode) / font $SUB_FONT"
fi

# ── 12) Render + outro splice (no subtitles over the outro) — never -shortest (same as v2)
#      The final video has no captions; requested subtitle files stay separate.
# Split into video and audio halves — the outro splice encodes the picture on its own
# and then stream-copies it, so the two halves have to be usable separately.
# Let x264 select the level from the canvas and frame rate, including 4K masters.
VENC=(-c:v libx264 -profile:v high -preset slow -crf 19 -pix_fmt yuv420p
      -g $((FPS*2)) -keyint_min "$FPS" -sc_threshold 0 -r "$FPS")
AENC=(-c:a aac -b:a 192k -ar 48000 -ac 2)
ENC=("${VENC[@]}" "${AENC[@]}" -movflags +faststart)
# The splice runs in two steps — **the audio is built in a separate ffmpeg run.**
# Putting a video chain and an audio chain in one filter_complex makes ffmpeg 7.1.1's
# scheduler drop audio frames (measured 2026-08-19). ~200 AAC frames then pile up on a
# single PTS, the sound runs 1.28s ahead of the picture from the 4s mark on, and the
# outro vanishes entirely while the report still says "spliced". Freezing the audio to a
# file first and feeding it to the render with -map leaves one chain, which never hits it.
#
# The transition does not use xfade. xfade renumbers the tail frames' PTS from 0 (measured:
# 103.9→104.5 is followed by 0→3.33), so the encoder throws everything after the transition
# away. setpts, fps_mode and timebase normalisation all fail to fix it because the filter
# reinit resets the frame counter too. The transition goes through black anyway, so pulling
# it apart with no overlap looks the same — fade the feature's tail down to black, fade the
# outro's head up from it, join. That makes the total feature + outro (not the
# feature + outro − XFADE of the xfade era).
#
# The join is the **concat demuxer over two encoded files**, not the concat filter. The
# filter mangles the junction the same way (measured 2026-08-19): it repeats the feature's
# last frame 18 times and drops the outro's first 18, so the logo hard-cuts in out of a
# frozen black, and under -fps_mode passthrough those 19 frames vanish outright. Encoding
# the two pieces separately and stream-copying them together leaves no filter at the seam.
AUDSRC="work/mix.wav"; VDUR="$VT"; FO=""
if outro_on; then
  OD=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUTRO_ASSET")
  FO=$(awk -v t="$VT" -v x="$XFADE" 'BEGIN{printf "%.6f", t-x}')
  VDUR=$(awk -v t="$VT" -v o="$OD" 'BEGIN{printf "%.6f", t+o}')
  ENDING=$(node -p "const p = require('./edit-plan.json'); p.endingSource === 'scene' ? p.ending : 'legacy'")
  BODY_FILTER="fade=t=out:st=$FO:d=$XFADE,"
  OUTRO_FILTER="fade=t=in:st=0:d=$XFADE,"
  BODY_AUDIO="afade=t=out:st=$FO:d=$XFADE,"
  OUTRO_AUDIO="afade=t=in:st=0:d=$XFADE,"
  case "$ENDING" in
    cut|end) BODY_FILTER=""; OUTRO_FILTER=""; BODY_AUDIO=""; OUTRO_AUDIO="" ;;
    dip|dip:white)
      # The final picture (including a spliced recording) carries the outgoing fade.
      BODY_FILTER=""
      HALF=$(awk -v d="$SCENE_FADE" -v t="$OD" 'BEGIN{print (d<t/4?d:t/4)}')
      OUTRO_COLOR=black; [ "$ENDING" != dip:white ] || OUTRO_COLOR=white
      OUTRO_FILTER="fade=t=in:st=0:d=$HALF:c=$OUTRO_COLOR,"
      ;;
  esac
  AFMT="aformat=sample_fmts=s16:sample_rates=48000:channel_layouts=stereo"
  ffmpeg -y -v error -i work/mix.wav -i "$OUTRO_ASSET" -filter_complex "
    [0:a]${BODY_AUDIO}$AFMT[ab];
    [1:a]${OUTRO_AUDIO}$AFMT[ao];
    [ab][ao]concat=n=2:v=0:a=1[a]
  " -map "[a]" -c:a pcm_s16le work/asplice.wav
  AUDSRC="work/asplice.wav"
fi

# Render the outro with the final scene's chosen entrance, at the size of the body: the two are stream-copied together.
if outro_on; then
  ffmpeg -y -v error -i "$OUTRO_ASSET" \
    -vf "${OUTRO_FILTER}scale=$W:$H:force_original_aspect_ratio=decrease:flags=lanczos,pad=$W:$H:-1:-1,setsar=1,format=yuv420p" -an "${VENC[@]}" work/outro-fade.mp4
fi

render() {                          # $1=clean output file; subtitles stay separate
  local OUT="$1"
  if outro_on; then
    # Both pieces get the same VENC so the concat demuxer can stream-copy them.
    ffmpeg -y -v error -i work/video.mp4 \
      -vf "${BODY_FILTER}setsar=1,format=yuv420p" \
      -an "${VENC[@]}" "work/body-$(basename "$OUT" .mp4).mp4"
    printf "file '%s'\nfile '%s'\n" "body-$(basename "$OUT" .mp4).mp4" "outro-fade.mp4" \
      > "work/join-$(basename "$OUT" .mp4).txt"
    ffmpeg -y -v error -f concat -safe 0 -i "work/join-$(basename "$OUT" .mp4).txt" -i "$AUDSRC" \
      -map 0:v -map 1:a -c:v copy "${AENC[@]}" -sn -movflags +faststart "$OUT"
  else
    ffmpeg -y -v error -i work/video.mp4 -i "$AUDSRC" -map 0:v -map 1:a "${ENC[@]}" -sn "$OUT"
  fi
}

render reel.mp4
if outro_on && [ "$ENDING" != "legacy" ]; then say "── outro splice: scene exit $ENDING → total ${VDUR}s"
elif outro_on; then say "── outro splice: black fade ${XFADE}s @ ${FO}s → total ${VDUR}s"
else say "── no outro (OUTRO=0, the channel ships without one): muxing the main part alone"; fi

rm -f reel-sub.mp4
say "── clean video only; optional subtitles remain separate files"

# ── 13) Final verification (same as v2)
RV=$(ffprobe -v error -select_streams v -show_entries stream=duration -of csv=p=0 reel.mp4)
RA=$(ffprobe -v error -select_streams a -show_entries stream=duration -of csv=p=0 reel.mp4)
LUFS=$(ffmpeg -hide_banner -i reel.mp4 -af loudnorm=I=-14:TP=-1:LRA=11:print_format=summary -f null - 2>&1 | sed -n 's/.*Input Integrated: *\(.*\)/\1/p')
FSTART=$(xxd -l 48 reel.mp4 | grep -c moov || true)
say "── reel.mp4: video ${RV}s / audio ${RA}s / loudness ${LUFS} / faststart $([ "$FSTART" -ge 1 ] && echo OK || echo unconfirmed)"

# ── 13a) Splice hard gates — this is the spot where the report said "spliced" while the
#    outro had silently gone missing (measured 2026-08-19). These exit 1, they don't warn.
#    A defect that disappears quietly has to be caught by eye by the next person, and it
#    usually gets caught after the episode is already published.
#      ① Different video and audio durations mean one of the two got cut.
#      ② A total that misses the expected duration means the outro dropped or the feature
#         got truncated.
#      ③ Audio packets sharing one timestamp (normal spacing 1024/48000 = 0.0213s) make
#         players run the rest of the sound ahead of the picture.
DURWHY="the feature got cut"
outro_on && DURWHY="the outro splice dropped or the feature got cut"
ptspile() {   # $1=file → number of audio packets spaced abnormally close
  ffprobe -v error -select_streams a:0 -show_packets -of csv=p=0 \
    -show_entries packet=pts_time "$1" \
    | awk -F, 'NR>1{if($1-p<0.012) n++} {p=$1} END{print n+0}'
}
avgate() {    # $1=file $2=role
  local F="$1" ROLE="$2" V A P
  V=$(ffprobe -v error -select_streams v -show_entries stream=duration -of csv=p=0 "$F")
  A=$(ffprobe -v error -select_streams a -show_entries stream=duration -of csv=p=0 "$F")
  awk -v a="$V" -v b="$A" 'BEGIN{d=a-b; if(d<0)d=-d; exit !(d<=0.05)}' \
    || { say "✗ $ROLE: video ${V}s ≠ audio ${A}s — one of the two got cut"; exit 1; }
  awk -v a="$V" -v b="$VDUR" 'BEGIN{d=a-b; if(d<0)d=-d; exit !(d<=0.1)}' \
    || { say "✗ $ROLE: duration ${V}s ≠ expected ${VDUR}s — ${DURWHY}"; exit 1; }
  P=$(ptspile "$F")
  [ "$P" -eq 0 ] \
    || { say "✗ $ROLE: ${P} audio packets share one timestamp — the sound will run ahead of the picture"; exit 1; }
  #    ④ The outro's fade-in has to actually ramp. A frame-count or duration check can't
  #       see this one: the concat filter used to hold the feature's last frame through the
  #       whole fade window, which keeps every count right while the logo hard-cuts in out
  #       of a frozen black (measured 2026-08-19). Sample brightness across the window and
  #       require it to move.
  if outro_on && [ -n "$OUTRO_FILTER" ]; then
    local SPREAD
    SPREAD=$(ffmpeg -v info -nostats -ss "$FO" -t "$(awk -v x="$XFADE" 'BEGIN{printf "%.3f", x*3}')" \
        -i "$F" -vf "signalstats,metadata=print:key=lavfi.signalstats.YAVG" -f null - 2>&1 \
      | awk '/YAVG=/{split($0,b,"YAVG="); v=b[2]+0; if(n++==0){lo=v;hi=v} if(v<lo)lo=v; if(v>hi)hi=v}
             END{printf "%.1f", hi-lo}')
    awk -v s="$SPREAD" 'BEGIN{exit !(s >= 20)}' \
      || { say "✗ $ROLE: the outro seam is flat (brightness spread ${SPREAD}) — the fade froze or dropped"; exit 1; }
  fi
  say "── $ROLE splice check: duration ${V}s (expected ${VDUR}s) · A/V gap $(awk -v a="$V" -v b="$A" 'BEGIN{d=a-b; if(d<0)d=-d; printf "%.3f", d}')s · PTS pile-ups 0${SPREAD:+ · seam ramp ${SPREAD}}"
}
avgate reel.mp4 "reel.mp4"

# Requested subtitle sidecars must contain cues before a separate upload.
if [ "$SUB" = "1" ]; then
  if [ -s subs.srt ]; then say "── subs.srt: ${SRTN} cues / $(wc -c < subs.srt | tr -d ' ') bytes (FB cap 200K)"
  else say "✗ SUB=1 but subs.srt is empty — check the subtitle-text column in segs.tsv"; exit 1; fi
fi
# ── Canvas comparison (gate 6) — don't proceed when the declared and measured sizes disagree.
#   **The check runs regardless of format; only the report line is conditional on format.env.** Adding
#   the line unconditionally would change the build-report.txt of an archived episode's rebuild right
#   there (regression axis ②).
#   It uses the `── ` prefix and doesn't start with `card ` — that keeps cardend()'s /^card / contract.
RDIM=$(ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=p=0:s=x reel.mp4)
if [ "$RDIM" != "${W}x${H}" ]; then
  say "✗ reel.mp4 is ${RDIM} but the declared canvas is ${W}x${H} — an asset or a filter is off"
  exit 1
fi
[ -f format.env ] && say "── canvas: declared ${W}x${H} · measured ${RDIM}"

# Cover = the moment everything up to the hero stat has appeared (an auto-picked frame fails to carry
# the hook — per the cover-optimization research)
# Pull it from the clean copy — a subtitle over the thumbnail collides with the cover copy
# The frame this pulls is the YouTube thumbnail as-is (absolute rule 12), and it is now pulled
# out of a moving still: a 5s punch cover sits at scale 1.062 at 3.2s (the zone top y190 lands at
# 143 instead of the old 163). A card holding a clip is unchanged at 1.035.
ffmpeg -y -v error -ss "${COVER_TS:-3.2}" -i reel.mp4 -frames:v 1 -q:v 2 cover.jpg
[ "$WARN" -eq 1 ] && say "── warnings present: check the ⚠ items above (regeneration advisories don't block the build)"
SILENT="${SILENT:-0}" node "$HERE/verify-assembled.js" .
say "── done"
