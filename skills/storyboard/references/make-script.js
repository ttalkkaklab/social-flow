#!/usr/bin/env node
/**
 * scenes.js → script.md — the shooting script is rendered, never copied by hand (no second copy).
 *
 *   node make-script.js <storyboard directory>     # defaults to the current directory
 *
 * scenes.js is the source of truth. Re-run this script whenever the copy changes — a hand edit
 * to script.md is erased by the next render. shot-script-template.md owns the document structure.
 *
 * Language: the script is written in the board's story language (STORY.language). Korean boards
 * get the Korean script; every other language gets the English one, and the spoken lines stay in
 * the language they were authored in. A legacy board with no recorded language and Hangul lines
 * renders in Korean.
 *
 * Lanes (scenes-schema §all-live-voice episodes):
 *   window.VOICE === "user"  → every shot. Filmed shots as [file/screen/action/lines],
 *                              the rest as voice-only recordings (voice/s<shot number>.wav).
 *   no VOICE (TTS episode)   → filmed shots only — generated scenes leave the user nothing to do.
 */
const fs = require("fs");
const path = require("path");

const dir = path.resolve(process.argv[2] || ".");
global.window = {};
require(path.join(dir, "scenes.js"));
window.SCENES = require("./render-routing.js").sceneRenderShots(window);
const S = global.window.SCENES || [];
const direction = require('./scene-direction.js');
const scenes = Array.isArray(window.STRUCTURE?.scenes) ? window.STRUCTURE.scenes : [];
const owners = new Map(scenes.filter(Boolean).map(scene => [scene.no, scene]));
const selected = new Map();
for (const [no, scene] of owners) {
  const cards = S.filter(card => card.scene === no);
  direction.resolve(scene, cards).shots.forEach((rows, i) => selected.set(cards[i], rows));
}
const FORMAT = global.window.FORMAT || "shorts-9x16";
const VOICE = global.window.VOICE === "user";
const topic = path.basename(path.dirname(dir)); // episodes/<topic>/storyboard
const channel = path.basename(path.dirname(path.dirname(path.dirname(dir))));

function scriptLanguage() {
  const tag = String(window.STORY?.language || "").trim().toLowerCase();
  if (tag) return tag.split("-")[0] === "ko" ? "ko" : "en";
  const text = JSON.stringify(S.map(s => [s.title, s.narration]));
  return /[\uac00-\ud7af]/.test(text) ? "ko" : "en";
}
const LANG = scriptLanguage();
const LI = LANG === "ko" ? 0 : 1; // index into [ko, en] label pairs from scene-direction.js

const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const plain = t => (t || "").replace(/\*\*/g, "");
const rec = s => s.visual && (s.visual.source === "recording" || s.visual.source === "screencast" ||
                             s.visual.picture === "recording");
/* A screencast splice (scenes-schema §screencast splice) is filmed the same way, but its voice is
   TTS, so the line guidance differs from a filmed shot. With sync:true only that shot keeps its own sound. */
const scast = s => !!(s.visual && s.visual.source === "screencast");
const slide = s => !!(s.visual && s.visual.slide);

const shots = [];
let total = 0;
S.forEach((s, i) => { shots.push({ s, no: i + 1, at: total }); total += s.duration || 0; });
const filmed = shots.filter(x => rec(x.s));
const body = shots.filter(x => x.s.type !== "outro");
const voiceShots = body.filter(x => !rec(x.s) && (x.s.narration || []).length);
const list = VOICE ? body : shots.filter(x => rec(x.s) && x.s.type !== "outro");

/* ── Localized copy. Korean strings are the original script; English mirrors them. ── */
const KO = {
  scenesLine: (f, b) => `${f} 촬영 / ${b} 샷(아웃트로 제외)`,
  title: "촬영 대본",
  introVoice: (f, v) => `전 샷의 대사를 실었다. **촬영 ${f}샷**은 화면을 조작하면서 말하고,
나머지 ${v}샷은 찍을 화면이 없으니 **소리만 녹음**한다.
대사 원문은 \`scenes.js\` 가 정본이고 이 문서는 그것을 읽기 좋게 옮긴 것이다 —
문장을 여기서 고치지 말고 스토리보드를 고친다.
`,
  introTts: f => `촬영 샷 ${f}개만 실었다 — 나머지 씬의 나레이션은 TTS 가 맡는다.
대사 원문은 \`scenes.js\` 가 정본이다.
`,
  todayHead: "## 오늘 찍을 것 (한눈에)",
  todayCols: "| 파일명 | 샷 | 무엇을 찍나 | 목표 길이 |",
  kindScreencast: "화면 녹화", kindFilm: "촬영",
  shotN: n => `샷 ${n}`,
  secs: n => `${n}초`,
  voiceSlide: "소리만 — 슬라이드 씬", voiceBg: "소리만 — 생성 배경 씬",
  saveNote: (ch, tp) => `> 파일은 전부 \`data/${ch}/episodes/${tp}/\` 아래의 위 경로에 **이 이름
> 그대로** 저장한다. 이름이 다르면 편집이 그 샷을 못 찾는다.`,
  prep: `## 찍기 전에 한 번 읽기

- **가로(16:9)로 찍는다.** 세로 클립은 빌더가 첫 ffmpeg 전에 멈춘다.
- **이 대본을 보조 모니터에 띄우고 메인 모니터만 녹화한다.**
- **샷 하나 = 파일 하나.** 앞뒤로 1초쯤 여유를 두되 그 여유에 말을 얹지 않는다.
- **대사를 그대로 암송할 필요는 없다.** 자연스럽게 말하되 숫자와 이름은 대본 그대로
  말한다 — 그 값들이 자막과 사실 검증의 기준이다.
- **틀리면 그 샷을 처음부터 다시 찍는다.** 파일을 지우고 새로 찍는 편이 빠르다.
- 터미널·편집기 폰트를 키운다. 화면이 축소돼서 기본 크기는 안 보인다.
- 방해 금지 모드를 켠다 — 알림 배너까지 찍힌다.
- 회사명·거래처명·계정명이 보이는 탭과 파일을 미리 닫거나 가짜 값으로 바꾼다.

## 카메라를 들기 전에 — 샷마다 느낌 · 사이즈 · 앵글이 적혀 있다

- **느낌이 먼저다.** 샷마다 "관객이 여기서 무엇을 느껴야 하나"가 적혀 있고 사이즈와 앵글은
  그것을 위해 고른 값이다. 화면이 예뻐도 그 느낌이 안 나오면 다시 찍는다.
- 같은 샷사이즈라도 렌즈와 카메라 위치에 따라 인물 뒤에 보이는 공간이 달라진다. 샷에 적힌 구도와 렌즈로 잡는다.
- **프레임 아래 끝을 관절에 두지 않는다** — 목·손목·팔꿈치·허리·무릎·발목 말고 가슴 중간·허벅지
  중간·정강이 중간에서 자른다.
- **아이레벨의 기준은 상대의 눈이다.** 앉은 사람을 서서 찍으면 30~50 cm 위에서 내려다보는
  하이 앵글이 되고 인터뷰이가 이유 없이 위축돼 보인다. 카메라를 놓기 전에 상대 눈이 몇 cm 에
  있는지 소리 내어 말하고 같이 앉는다.
- **두 사람(또는 사람과 그가 보는 것)이 나오면 선이 생긴다.** 첫 샷 전에 한쪽을 정하고 "A 왼쪽,
  B 오른쪽"을 소리 내어 말한 뒤 그 씬이 끝날 때까지 그 문장이 뒤집히지 않게 찍는다. 반대편
  조명이 좋아도 자리를 옮기지 말고 같은 편에서 더 가까이 가거나 각도만 돌린다.
- **같은 피사체를 다시 찍을 땐 각도를 30도 이상 벌리거나 크기를 두 단계 바꾸거나 동작 중간에
  끊는다.** 반 걸음만 옮기면 컷이 튄다 — 확실히 바꾸거나 아예 안 바꾼다.
- 씬의 기본 소리 원근과 샷별 변화를 확인한다. 마이크를 옮긴 샷은 앞뒤 소리가 어떻게 이어지는지 듣는다.
- **카메라를 움직이는 샷은 앞뒤에 정지 3초를 찍는다.** 시작 그림에서 3초 멈춤 → 움직임 → 끝
  그림에서 3초 멈춤. 이 정지 구간이 없으면 그 컷은 편집에서 앞뒤 어디에도 안 붙는다. 시작 그림과
  끝 그림이 샷마다 적혀 있다 — 둘이 정해지지 않은 팬은 걸지 않는다.
- **팬·틸트는 손목이 아니라 허리다.** 삼각대가 없으면 두 팔꿈치를 몸통에 붙이고 허리를 통째로
  돌린다. 90도 도는 데 5초쯤(속으로 다섯) — 배경에 기둥·창틀 같은 세로선이 많아 뚝뚝 끊겨 보이면
  속도를 줄이기 전에 더 넓게 잡고 대상에 다가간다.
- **다가가는 샷은 줌이 아니라 걸음이다.** 줌은 배경까지 같이 키우고, 걸어가면 인물만 커지고 배경은
  그대로다. 도착할 자리에 먼저 초점을 잡아 잠그고(AF/AE 락) 출발한다 — 출발점에 초점을 두면 가는 내내
  화면이 숨을 쉰다. 무릎을 살짝 굽히고 뒤꿈치부터 딛는다.
`,
  camera: [
    [/^(?:static|fixed|locked)/i, "고정 — 삼각대나 팔꿈치를 붙인 채 움직이지 않는다"],
    [/^dolly zoom out/i, "달리 아웃 + 줌 인 — 물러나며 손가락으로 줌을 당긴다. 인물 크기가 안 변하게 걸음과 줌 속도를 맞춘다. 배경이 앞으로 몰려와 겹친다(궁지)"],
    [/^dolly zoom/i, "달리 인 + 줌 아웃 — 다가가며 렌즈를 넓힌다. 인물 크기가 안 변하게 걸음과 줌 속도를 맞춘다. 배경이 뒤로 물러난다(고립). 인물은 서 있는다"],
    [/^dolly in/i, "달리 인 — 줌 말고 걸어서 다가간다. 도착 자리에 초점을 먼저 잠근다"],
    [/^dolly out/i, "달리 아웃 — 줌 말고 걸어서 물러난다. 도착 자리에 초점을 먼저 잠근다"],
    [/^zoom in/i, "줌 인 — 제자리에서 손가락으로만 당긴다. 배경이 등 뒤에 눌린다(압박)"],
    [/^zoom out/i, "줌 아웃 — 제자리에서 손가락으로만 넓힌다"],
    [/^whip pan/i, "휩 팬 — 잔상이 남게 후려친다. 양 끝 사이즈를 같게, 소리(효과음·비트)에 정확히 맞춘다"],
    [/^pan/i, "팬 — 제자리에서 허리째 좌우로 돈다. 앞뒤 3초 정지, 90도에 5초쯤"],
    [/^tilt up/i, "틸트 업 — 제자리에서 고개를 젖히듯 올린다(높이는 그대로). 다 보는 데 걸리는 시간이 크기다. 앞뒤 3초 정지"],
    [/^tilt down/i, "틸트 다운 — 제자리에서 내려다보듯 내린다(높이는 그대로). 앞뒤 3초 정지"],
    [/^truck/i, "트럭 — 게걸음으로 옆으로 평행 이동. 인물이 가는 쪽에 공간을 남긴 채 같은 속도로"],
    [/^pedestal up|^crane up/i, "붐 업 — 고개가 아니라 카메라 높이를 올린다(사다리·팔). 각도는 그대로"],
    [/^pedestal down|^crane down/i, "붐 다운 — 카메라 높이를 내린다. 각도는 그대로"],
    [/^tracking/i, "트래킹 — 움직이는 인물과 같은 속도로 따라간다. 인물이 프레임 안 늘 같은 자리, 리드룸 일정하게"],
    [/^arc shot/i, "아크 — 인물을 중심으로 반원을 걷는다. 거리 일정하게"],
    [/^(?:handheld|shaky)/i, "핸드헬드 — 몸통에 붙여 들고 미세하게만 흔들린다"],
    [/^(?:aerial|drone)/i, "드론 — 경로는 프리비즈대로"],
  ],
  cameraUnknown: m => `${m} (어휘 밖 — directing-grammar §4)`,
  speed: v => `속도 ${v}`,
  cameraLabel: "카메라", startEnd: "시작 → 끝",
  noStart: "(시작 그림 없음)", noEnd: "(끝 그림 없음 — 팬·달리는 걸지 않는다)",
  size: { els: "익스트림 롱(완전 풀)", ls: "롱·와이드", ws: "와이드", fs: "풀숏", mfs: "니숏(미디엄 풀)", ms: "미디엄",
          mcu: "바스트(미디엄 클로즈업)", cu: "클로즈업", choker: "초커", ecu: "익스트림 클로즈업", insert: "인서트",
          two: "투샷", three: "쓰리샷", ots: "어깨 너머", pov: "1인칭 시점", back: "뒷모습", cutaway: "컷어웨이", reaction: "리액션" },
  angle: { eye: "아이레벨 — 카메라를 상대 눈높이에",
           shoulder: "어깨 높이 — 눈높이보다 살짝 낮게 수평으로",
           hip: "허리 높이 — 손동작·소품·걷는 리듬을 담는 허리 높이",
           knee: "무릎 높이 — 발걸음과 낮은 시선의 속도감",
           high: "하이 앵글(부감) — 상대 눈보다 위에서 내려다본다",
           bird: "버즈아이 뷰 — 높은 사선에서 급각도로 내려다본다",
           low: "로우 앵글(앙각) — 상대 눈보다 아래에서 올려다본다",
           worm: "웜즈아이 뷰 — 바닥에 밀착해 극단적으로 올려다본다",
           overhead: "탑샷 — 바로 위에서 수직으로",
           ground: "그라운드 레벨 — 지면 바로 위에서 낮게",
           dutch: "더치 — 수평을 기울인다(장면의 불균형이 필요할 때, 이유를 샷에 적는다)" },
  feel: "느낌", feelMissing: "(적히지 않음 — 스토리보드에서 shot.feel 을 먼저 적는다)",
  sizeAngle: "사이즈·앵글", place: "자리", placePrefix: "카메라 기준 — ", line: v => `선: ${v}`,
  lens: "렌즈 설정", rackFocus: "초점 이동", compositionL: "구도",
  depthModes: { shallow: "얕은 심도", moderate: "중간 심도", deep: "딥포커스", none: "심도 선택 없음" },
  depthL: "심도", depthReads: n => ` · 읽을 정보 ${n}개`, depthFocus: f => ` · 초점 ${f}`,
  depthPlanes: p => ` · 앞에서 뒤로 ${p}`, depthIntent: "심도 의도", depthKnob: "심도 손잡이",
  depthShallow: "조리개를 열거나 피사체에 붙거나 망원으로 당기거나 배경을 뒤로 뗀다 — 후보정 흐림으로 대신하지 않는다.",
  depthModerate: "손이 가장 멀리 뻗을 때도 표정과 손이 함께 선명하도록 조리개와 초점 거리를 조절한다.",
  depthDeep: "조리개를 조이고 빛을 더 준다 — 전경·중경·원경이 한 프레임에서 같이 읽혀야 한다.",
  soundPerspective: "소리의 원근", near: "인물 가까이", full: "공간 전체",
  eyelineL: "시선", matchShot: n => ` · 연결 컷 ${n}`, eyelineIntent: "시선 의도", eyelineMarker: "시선 기준물",
  eyelineMarkerDefault: "상대 눈높이에 표식을 두고 그 방향에서 상대 대사를 읽는다.",
  azimuth: "수평 각도", azimuthText: a => `이 편의 축에서 ${a}°`, coverageAction: "동작에 붙일 컷",
  crossMethods: { camera_move: "카메라가 화면 안에서 선을 넘는다", subject_move: "인물 이동으로 선이 바뀐다", neutral: "중립 샷을 거친다", intentional: "혼란을 의도한다" },
  crossing: "선 넘기", bridge: n => ` · 중립 샷 ${n}`, diegetic: "현장음",
  voiceOnlyHead: `## 소리만 녹음하는 샷

찍을 화면이 없는 샷은 화면(배경 그림·슬라이드) 위에 목소리만 얹는다. **촬영 샷과
같은 자리에서 같은 마이크로 이어 녹음한다** — 자리가 바뀌면 톤이 튀어 편집에서
붙는 자리가 들린다. 샷 하나가 파일 하나이고, 문장 사이는 반 박자 쉬어 준다 —
그 쉼이 화면 전환(리빌)의 기준점이다.
`,
  event: "사건", turnL: "전환",
  beats: { hook: "커버", hooking: "후킹", drip: "전개", result: "결과물", body: "내용", turn: "전환", cta: "마무리" },
  shotHead: "샷",
  saveFile: "저장할 파일", useRange: s => `${s}초 — 이 구간만 영상에 들어간다`, useRangeL: "쓸 구간",
  screen: "화면", action: "행동", speak: "말", speakTts: "녹화하면서 말하지 않아도 된다 — 이 샷의 목소리는 TTS 가 얹는다",
  voiceOnly: "소리만 녹음한다", slideScreen: (f, p) => `슬라이드 \`${f}\` (승인 뒤 제작) — ${p}`,
  bgScreen: bg => `만들어 둘 배경 그림 \`${bg}\` — 찍을 것 없다`,
  info: "이 샷이 전하는 것", onScreen: "화면에 뜰 글자", source: f => `출처 «${f}»`,
  lines: "대사", noLines: "(말하지 않는다)", ttsLines: "이 샷에 얹힐 대사** (TTS — 읽지 않아도 된다)",
  readAs: t => `읽기 — ${t}`, done: "끝나면", doneText: "녹화 정지 → 위 파일명으로 저장",
  outro: "마지막 샷 뒤에는 공용 아웃트로가 자동으로 붙는다 — 찍을 것도 말할 것도 없다.",
  log: (n, f, v) => `script.md 작성 완료 · ${n}줄 · 촬영 ${f}샷` + (v === null ? " · TTS 회차" : ` · 소리만 ${v}샷`),
};

const EN = {
  scenesLine: (f, b) => `${f} filmed / ${b} shots (outro excluded)`,
  title: "Shooting script",
  introVoice: (f, v) => `Every shot's lines are here. Speak the **${f} filmed shots** while operating the screen;
the other ${v} shots have nothing to film, so **record voice only**.
\`scenes.js\` holds the original lines and this document is a readable copy of it —
don't fix sentences here, fix the storyboard.
`,
  introTts: f => `Only the ${f} filmed shots are listed — TTS voices the narration of the other scenes.
\`scenes.js\` holds the original lines.
`,
  todayHead: "## What to film today (at a glance)",
  todayCols: "| Filename | Shot | What to film | Target length |",
  kindScreencast: "Screen recording", kindFilm: "Filmed",
  shotN: n => `Shot ${n}`,
  secs: n => `${n}s`,
  voiceSlide: "Voice only — slide scene", voiceBg: "Voice only — generated background scene",
  saveNote: (ch, tp) => `> Save every file at the path above under \`data/${ch}/episodes/${tp}/\`, **with exactly
> this name**. A different name means the edit can't find the shot.`,
  prep: `## Read once before filming

- **Film landscape (16:9).** The builder stops a portrait clip before the first ffmpeg call.
- **Put this script on a second monitor and record only the main monitor.**
- **One shot = one file.** Leave about a second of slack at each end, and don't speak over it.
- **You don't need to recite the lines word for word.** Speak naturally, but say numbers and
  names exactly as written — they anchor the subtitles and the fact check.
- **If you slip, refilm the shot from the top.** Deleting the file and starting over is faster.
- Enlarge terminal and editor fonts. The picture is scaled down, so default sizes are unreadable.
- Turn on Do Not Disturb — notification banners get recorded too.
- Close tabs and files that show company, client or account names, or replace them with fake values.

## Before you pick up the camera — every shot lists feel · size · angle

- **Feel comes first.** Each shot says what the audience should feel there, and the size and angle
  were chosen for it. If the picture looks good but the feel isn't there, refilm.
- The same shot size shows different space behind the subject depending on lens and camera position. Frame with the composition and lens written on the shot.
- **Don't put the bottom frame edge on a joint** — not the neck, wrist, elbow, waist, knee or ankle;
  cut mid-chest, mid-thigh or mid-shin.
- **Eye level means the subject's eyes.** Filming a seated person while standing gives a high angle
  from 30–50 cm above, and the interviewee looks diminished for no reason. Before placing the camera,
  say out loud how high their eyes are and sit down with them.
- **Two people (or a person and what they look at) create a line.** Before the first shot, pick a side,
  say "A left, B right" out loud, and keep that sentence true until the scene ends. Even if the light is
  better on the other side, don't move across — get closer or turn the angle on the same side.
- **When refilming the same subject, open the angle by 30° or more, change size by two steps, or cut
  mid-action.** Moving half a step makes the cut jump — change clearly or not at all.
- Check the scene's base sound perspective and each shot's change. Where the mic moved, listen to how the sound joins either side.
- **Hold still for 3 seconds before and after any camera move.** 3 s on the start picture → move → 3 s
  on the end picture. Without those holds the cut joins nothing in the edit. Every shot lists its start
  and end picture — don't pan without both.
- **Pan and tilt from the waist, not the wrist.** Without a tripod, tuck both elbows in and turn the
  whole torso. About 5 seconds for 90° (count five) — if vertical lines like pillars or window frames
  stutter, frame wider and move closer before slowing down.
- **Move in by walking, not zooming.** A zoom enlarges the background too; walking enlarges only the
  subject. Lock focus on the landing spot first (AF/AE lock) and then move — focusing on the start
  makes the picture breathe all the way. Bend your knees slightly and step heel first.
`,
  camera: [
    [/^(?:static|fixed|locked)/i, "Static — tripod or elbows tucked, no movement"],
    [/^dolly zoom out/i, "Dolly out + zoom in — step back while zooming in. Match walk and zoom so the subject's size holds. The background rushes forward and crowds in (cornered)"],
    [/^dolly zoom/i, "Dolly in + zoom out — step in while widening. Match walk and zoom so the subject's size holds. The background falls away (isolation). The subject stands still"],
    [/^dolly in/i, "Dolly in — walk in, don't zoom. Lock focus on the landing spot first"],
    [/^dolly out/i, "Dolly out — walk back, don't zoom. Lock focus on the landing spot first"],
    [/^zoom in/i, "Zoom in — stay put and zoom only. The background presses against the subject (pressure)"],
    [/^zoom out/i, "Zoom out — stay put and widen only"],
    [/^whip pan/i, "Whip pan — snap hard enough to blur. Match the size at both ends and hit the sound (effect or beat) exactly"],
    [/^pan/i, "Pan — turn left or right from the waist in place. 3 s hold at each end, about 5 s for 90°"],
    [/^tilt up/i, "Tilt up — raise as if lifting your head, height unchanged. The time it takes to see it all is its scale. 3 s holds"],
    [/^tilt down/i, "Tilt down — lower as if looking down, height unchanged. 3 s holds"],
    [/^truck/i, "Truck — sidestep in parallel, at the subject's pace, leaving space on the side they move toward"],
    [/^pedestal up|^crane up/i, "Boom up — raise the camera's height, not its tilt (ladder or arm). Angle unchanged"],
    [/^pedestal down|^crane down/i, "Boom down — lower the camera's height. Angle unchanged"],
    [/^tracking/i, "Tracking — follow the moving subject at their speed; keep them in the same place in frame with constant lead room"],
    [/^arc shot/i, "Arc — walk a half circle around the subject at a constant distance"],
    [/^(?:handheld|shaky)/i, "Handheld — hold against the body, with only slight movement"],
    [/^(?:aerial|drone)/i, "Drone — fly the previz path"],
  ],
  cameraUnknown: m => `${m} (outside the vocabulary — directing-grammar §4)`,
  speed: v => `speed ${v}`,
  cameraLabel: "Camera", startEnd: "Start → end",
  noStart: "(no start picture)", noEnd: "(no end picture — don't pan or dolly)",
  size: { els: "extreme long shot", ls: "long / wide", ws: "wide", fs: "full shot", mfs: "medium full (knee)", ms: "medium",
          mcu: "medium close-up", cu: "close-up", choker: "choker", ecu: "extreme close-up", insert: "insert",
          two: "two-shot", three: "three-shot", ots: "over the shoulder", pov: "point of view", back: "from behind", cutaway: "cutaway", reaction: "reaction" },
  angle: { eye: "eye level — camera at the subject's eye height",
           shoulder: "shoulder level — slightly below eye height for balanced dialogue",
           hip: "hip level — waist/hip height for hands, props and stride",
           knee: "knee level — knee height for footwork, momentum or low perspective",
           high: "high angle — looking down from above their eyes",
           bird: "bird's-eye view — steep elevated oblique angle looking down",
           low: "low angle — looking up from below their eyes",
           worm: "worm's-eye view — floor-hugging extreme upward angle",
           overhead: "overhead — straight down from above",
           ground: "ground level — low, just above the floor",
           dutch: "dutch — tilt the horizon (when the scene needs imbalance; write the reason on the shot)" },
  feel: "Feel", feelMissing: "(not written — write shot.feel on the storyboard first)",
  sizeAngle: "Size · angle", place: "Positions", placePrefix: "from camera — ", line: v => `line: ${v}`,
  lens: "Lens settings", rackFocus: "Rack focus", compositionL: "Composition",
  depthModes: { shallow: "shallow depth", moderate: "moderate depth", deep: "deep focus", none: "no depth choice" },
  depthL: "Depth", depthReads: n => ` · ${n} things to read`, depthFocus: f => ` · focus ${f}`,
  depthPlanes: p => ` · front to back ${p}`, depthIntent: "Depth intent", depthKnob: "Depth controls",
  depthShallow: "Open the aperture, get close, go longer or separate the background — don't fake it with post blur.",
  depthModerate: "Set the aperture and focus distance so the face and gesture stay sharp at full reach.",
  depthDeep: "Stop down and add light — foreground, middle and background must read in one frame.",
  soundPerspective: "Sound perspective", near: "close to the subject", full: "whole space",
  eyelineL: "Eyeline", matchShot: n => ` · matching cut ${n}`, eyelineIntent: "Eyeline intent", eyelineMarker: "Eyeline marker",
  eyelineMarkerDefault: "Put a mark at the other person's eye height and read their lines from that direction.",
  azimuth: "Horizontal angle", azimuthText: a => `${a}° from this side's axis`, coverageAction: "Cut on action",
  crossMethods: { camera_move: "the camera crosses the line on screen", subject_move: "a subject's move changes the line", neutral: "pass through a neutral shot", intentional: "confusion is intended" },
  crossing: "Line crossing", bridge: n => ` · neutral shot ${n}`, diegetic: "Location sound",
  voiceOnlyHead: `## Voice-only shots

Shots with nothing to film carry only your voice over the picture (background image or slide).
**Record them in the same place with the same mic as the filmed shots** — a new spot changes the tone,
and the join is audible in the edit. One shot is one file; leave half a beat between sentences —
that pause is where the screen reveals land.
`,
  event: "Event", turnL: "turn",
  beats: { hook: "cover", hooking: "hooking", drip: "beat", result: "result", body: "body", turn: "turn", cta: "closing" },
  shotHead: "Shot",
  saveFile: "Save as", useRange: s => `${s}s — only this range goes into the video`, useRangeL: "Range used",
  screen: "Screen", action: "Action", speak: "Voice", speakTts: "You don't need to speak while recording — TTS voices this shot",
  voiceOnly: "record voice only", slideScreen: (f, p) => `slide \`${f}\` (built after approval) — ${p}`,
  bgScreen: bg => `background image to generate \`${bg}\` — nothing to film`,
  info: "What this shot tells", onScreen: "On-screen text", source: f => `source «${f}»`,
  lines: "Lines", noLines: "(no lines)", ttsLines: "Lines laid over this shot** (TTS — no need to read)",
  readAs: t => `say as — ${t}`, done: "When done", doneText: "stop recording → save under the filename above",
  outro: "The shared outro is attached after the last shot automatically — nothing to film or say.",
  log: (n, f, v) => `script.md written · ${n} lines · ${f} filmed shots` + (v === null ? " · TTS episode" : ` · ${v} voice-only shots`),
};
const L = LANG === "ko" ? KO : EN;

let m = `---
topic: ${topic}
mode: ${filmed.length === body.length ? "screencast" : "mixed"}
format: ${FORMAT}
language: ${LANG}
scenes: ${L.scenesLine(filmed.length, body.length)}
target: ${mmss(total)}
generated: ${new Date().toISOString().slice(0, 10)}
---

# ${L.title} — ${plain(S[0] && S[0].title) || topic}

`;

m += VOICE ? L.introVoice(filmed.length, voiceShots.length) : L.introTts(filmed.length);

m += `
${L.todayHead}

${L.todayCols}
|---|---|---|---|
`;
filmed.forEach(x => {
  const kind = scast(x.s) ? L.kindScreencast : L.kindFilm;
  m += `| \`${x.s.visual.clip}\` | ${L.shotN(x.no)} | ${kind} — ${x.s.visual.shot} | ~${L.secs(x.s.visual.takeSec || x.s.duration)} |\n`;
});
if (VOICE) voiceShots.forEach(x => {
  const what = slide(x.s) ? L.voiceSlide : L.voiceBg;
  m += `| \`voice/s${x.no}.wav\` | ${L.shotN(x.no)} | ${what} | ~${L.secs(x.s.duration)} |\n`;
});

m += `
${L.saveNote(channel, topic)}

${L.prep}`;

// visual.camera on a filmed shot → what the person holding the phone actually does (directing-grammar §4·§7, L13–L15).
const cameraLine = cam => {
  if (!cam || !cam.movement) return "";
  const hit = L.camera.find(([re]) => re.test(String(cam.movement).trim()));
  const how = hit ? hit[1] : L.cameraUnknown(cam.movement);
  const bits = [how];
  if (cam.target) bits.push(cam.target);
  if (cam.cue) bits.push(cam.cue);
  if (cam.speed && !/^(?:static|fixed|locked)/i.test(cam.movement)) bits.push(L.speed(cam.speed));
  let out = `**${L.cameraLabel}**: ${bits.join(" · ")}\n`;
  if (cam.framing || cam.end) out += `**${L.startEnd}**: ${cam.framing || L.noStart} → ${cam.end || L.noEnd}\n`;
  return out;
};

const shotLine = s => {
  const sh = s.shot || {}, frame = direction.framing(s), rows = selected.get(s) || {};
  const camera = {...s.visual?.camera};
  if (rows.camera) {
    camera.movement = rows.camera.id ? direction.movement(rows.camera.id) : rows.camera.value;
    camera.speed = rows.camera.speed || camera.speed;
  }
  const sz = [L.size[frame.size] || frame.size, frame.crop, L.size[frame.viewpoint] || frame.viewpoint,
    L.size[frame.arrangement] || frame.arrangement, L.size[frame.cutRole] || frame.cutRole].filter(Boolean).join(' · ');
  const rollLabel = typeof frame.rollDeg === 'number' && Math.abs(frame.rollDeg) >= 0.5
    ? (LANG === 'ko'
      ? `더치 ${frame.rollDeg > 0 ? '+' : ''}${Math.round(frame.rollDeg * 10) / 10}°(${frame.rollDeg > 0 ? '시계' : '반시계'})`
      : `dutch ${frame.rollDeg > 0 ? '+' : ''}${Math.round(frame.rollDeg * 10) / 10}° (${frame.rollDeg > 0 ? 'CW' : 'CCW'})`)
    : '';
  const an = [L.angle[frame.angle] || frame.angle, rollLabel].filter(Boolean).join(" · ");
  let out = "";
  out += `**${L.feel}**: ${sh.feel || L.feelMissing}\n`;
  if (sz || an) out += `**${L.sizeAngle}**: ${[sz, an].filter(Boolean).join(" · ")}\n`;
  const sp = sh.space || {};
  if (sp.layout || sp.facing || sp.line || sp.light) {
    const bits = [];
    if (sp.layout) bits.push(sp.layout);
    if (sp.facing) bits.push(sp.facing);
    if (sp.line) bits.push(L.line(sp.line));
    if (sp.light) bits.push(sp.light);
    out += `**${L.place}**: ${L.placePrefix}${bits.join(" · ")}\n`;
  }
  out += cameraLine(camera);
  const optics = direction.opticsWords(camera);
  if (optics) out += `**${L.lens}** · ` + optics + '\n';
  const focus = (sh.techniques || []).find(choice => choice.id === 'camera.rack-focus');
  if (focus) out += `**${L.rackFocus}** · ` + [focus.from,focus.to].filter(Boolean).join(' → ') + (focus.on ? ' · ' + focus.on : '') + '\n';
  for (const key of ['axis','continuity','continuityChange','lighting','shotLight']) {
    if (rows[key] && rows[key].source !== 'scene') out += '**' + direction.labels[key][LI] + '** · ' + rows[key].value + '\n';
  }
  if (sh.composition) {
    const composition = require("./structure-contract.js").compositionText(sh.composition);
    out += `**${L.compositionL}**: ${composition || sh.composition.reason || ""}\n`;
  }
  const depth = sh.depth;
  if (depth) {
    const modeLabel = L.depthModes[depth.mode] || depth.mode;
    out += `**${L.depthL}**: ${modeLabel}${depth.reads ? L.depthReads(depth.reads) : ""}${depth.focus ? L.depthFocus(depth.focus) : Array.isArray(depth.planes) ? L.depthPlanes(depth.planes.join(" / ")) : ""}\n`;
    if (depth.reason) out += `**${L.depthIntent}**: ${depth.reason}\n`;
    if (depth.mode === "shallow") out += `**${L.depthKnob}**: ${L.depthShallow}\n`;
    if (depth.mode === "moderate") out += `**${L.depthKnob}**: ${L.depthModerate}\n`;
    if (depth.mode === "deep") out += `**${L.depthKnob}**: ${L.depthDeep}\n`;
  }
  const perspective = rows.soundPerspective?.value || s.sound?.perspective || depth?.sound;
  if (perspective) out += `**${L.soundPerspective}** · ${perspective === "near" ? L.near : L.full}\n`;
  const eye = sh.eyeline;
  if (eye) {
    out += `**${L.eyelineL}**: ${require("./structure-contract.js").eyelineText(eye)}${eye.matchShot ? L.matchShot(eye.matchShot) : ""}\n`;
    if (eye.reason) out += `**${L.eyelineIntent}**: ${eye.reason}\n`;
    if (eye.mode !== "none" && eye.mode !== "lens") out += `**${L.eyelineMarker}**: ${eye.marker || L.eyelineMarkerDefault}\n`;
  }
  const coverage = sh.coverage || {};
  if (Number.isFinite(coverage.azimuth)) out += `**${L.azimuth}**: ${L.azimuthText(coverage.azimuth)}\n`;
  if (coverage.action) out += `**${L.coverageAction}**: ${coverage.action}\n`;
  const crossing = sh.lineCrossing;
  if (crossing) {
    const method = L.crossMethods[crossing.method] || crossing.method;
    out += `**${L.crossing}**: ${method} · ${crossing.from} → ${crossing.to} · ${crossing.reason}${crossing.bridgeShot ? L.bridge(crossing.bridgeShot) : ""}\n`;
  }
  const sound = s.sound?.diegetic || s.visual?.audio;
  if (sound) out += `**${L.diegetic}** · ` + sound + '\n';
  return out;
};

if (VOICE) m += `\n${L.voiceOnlyHead}`;

m += `
---
`;

let curChapter = null, curScene = null;
list.forEach(({ s, no, at }) => {
  if (s.type === "outro") return;
  if (s.chapter && s.chapter !== curChapter) {
    curChapter = s.chapter;
    m += `\n## ▶ ${curChapter}  \`${mmss(at)}\`\n`;
    curScene = null;
  }
  if (s.scene !== curScene) {
    curScene = s.scene;
    m += `\n### S#${s.scene}. ${s.sceneSlug}\n`;
    // window.STRUCTURE (scenes-schema §structure) — the scene's event and turn, so the person
    // filming knows what has to change on camera before the first shot heading.
    const sc = owners.get(s.scene);
    for (const [key,row] of Object.entries(direction.base(sc))) m += '\n**' + direction.labels[key][LI] + '** · ' + row.value + '\n';
    if (sc) m += `\n${L.event}: ${sc.event || ""}${sc.charge && sc.charge.open !== undefined && sc.charge.close !== undefined ? ` · ${L.turnL}: ${sc.charge.open} → ${sc.charge.close}` : ""}, ${sc.turn || ""}\n`;
  }
  const beat = L.beats[s.beat] || s.beat || s.type;
  m += `\n#### ${L.shotHead} ${no} — ${plain(s.title) || s.type} · ${beat} · ${L.secs(s.duration)}\n\n`;
  if (rec(s)) {
    m += `**${L.saveFile}**: \`${s.visual.clip}\`\n`;
    if (scast(s) && s.visual.at) m += `**${L.useRangeL}**: ${L.useRange(s.visual.at)}\n`;
    m += `**${L.screen}**: ${s.visual.shot}\n`;
    m += `**${L.action}**: ${s.visual.action}\n`;
    if (scast(s) && !s.visual.sync)
      m += `**${L.speak}**: ${L.speakTts}\n`;
  } else if (slide(s)) {
    m += `**${L.saveFile}**: \`voice/s${no}.wav\` — ${L.voiceOnly}\n`;
    m += `**${L.screen}**: ${L.slideScreen(s.visual.slide.file, s.visual.slide.plan)}\n`;
  } else {
    m += `**${L.saveFile}**: \`voice/s${no}.wav\` — ${L.voiceOnly}\n`;
    m += `**${L.screen}**: ${L.bgScreen(s.visual.bg)}\n`;
  }
  m += shotLine(s);
  if (s.shot && s.shot.info) m += `**${L.info}**: ${s.shot.info}\n`;
  const caps = (s.bullets || []).filter(b => b && (b.t || b.d));
  if (caps.length)
    m += `**${L.onScreen}**: ${caps.map(b => [plain(b.t), b.d].filter(Boolean).join(" — ")).join(" · ")}${s.footnote ? ` · ${L.source(s.footnote)}` : ""}\n`;
  else if (s.footnote) m += `**${L.onScreen}**: ${L.source(s.footnote)}\n`;

  const narr = s.narration || [];
  if (!narr.length) { m += `\n**${L.lines}**: ${L.noLines}\n`; }
  else {
    m += scast(s) && !s.visual.sync ? `\n**${L.ttsLines}\n\n` : `\n**${L.lines}**\n\n`;
    narr.forEach((n, k) => {
      const line = n.sub || n.tts;
      m += `${k + 1}. ${line}\n`;
      if (n.tts && n.sub && n.tts !== n.sub) m += `   <sub>${L.readAs(n.tts)}</sub>\n`;
    });
  }
  if (rec(s)) m += `\n**${L.done}**: ${L.doneText}\n`;
  m += `\n`;
});

m += `---

${L.outro}
`;

fs.writeFileSync(path.join(dir, "script.md"), m);
console.log(L.log(m.split("\n").length, filmed.length, VOICE ? voiceShots.length : null));
