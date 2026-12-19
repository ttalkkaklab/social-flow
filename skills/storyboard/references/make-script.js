#!/usr/bin/env node
/**
 * scenes.js → script.md 렌더 — 촬영 대본은 손으로 옮겨 적지 않는다 (두 벌 관리 금지).
 *
 *   node make-script.js <storyboard 디렉토리>     # 생략하면 현재 디렉토리
 *
 * scenes.js 가 SoT 다. 문안이 바뀌면 이 스크립트를 다시 돌린다 — script.md 를 직접
 * 고치면 다음 렌더가 그 수정을 지운다. 문서 구조의 정본은 shot-script-template.md.
 *
 * 레인 분기 (scenes-schema §전 씬 육성 회차):
 *   window.VOICE === "user"  → 전 샷 수록. 촬영 샷은 [파일/화면/행동/대사],
 *                              나머지는 소리만 녹음(voice/s<샷번호>.wav).
 *   VOICE 부재(TTS 회차)     → 촬영 샷만 수록 — 생성 씬은 사용자가 할 일이 없다.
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

const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const plain = t => (t || "").replace(/\*\*/g, "");
const rec = s => s.visual && (s.visual.source === "recording" || s.visual.source === "screencast" ||
                             s.visual.picture === "recording");
/* 화면 녹화 삽입(scenes-schema §screencast splice) — 찍는 것은 같지만 목소리는 TTS 라
   촬영 샷과 대사 안내가 다르다. sync:true 면 그 샷만 자기 소리를 쓴다. */
const scast = s => !!(s.visual && s.visual.source === "screencast");
const slide = s => !!(s.visual && s.visual.slide);

const shots = [];
let total = 0;
S.forEach((s, i) => { shots.push({ s, no: i + 1, at: total }); total += s.duration || 0; });
const filmed = shots.filter(x => rec(x.s));
const body = shots.filter(x => x.s.type !== "outro");
const voiceShots = body.filter(x => !rec(x.s) && (x.s.narration || []).length);
const list = VOICE ? body : shots.filter(x => rec(x.s) && x.s.type !== "outro");

let m = `---
topic: ${topic}
mode: ${filmed.length === body.length ? "screencast" : "mixed"}
format: ${FORMAT}
scenes: ${filmed.length} 촬영 / ${body.length} 샷(아웃트로 제외)
target: ${mmss(total)}
generated: ${new Date().toISOString().slice(0, 10)}
---

# 촬영 대본 — ${plain(S[0] && S[0].title) || topic}

`;

if (VOICE) {
  m += `전 샷의 대사를 실었다. **촬영 ${filmed.length}샷**은 화면을 조작하면서 말하고,
나머지 ${voiceShots.length}샷은 찍을 화면이 없으니 **소리만 녹음**한다.
대사 원문은 \`scenes.js\` 가 정본이고 이 문서는 그것을 읽기 좋게 옮긴 것이다 —
문장을 여기서 고치지 말고 스토리보드를 고친다.
`;
} else {
  m += `촬영 샷 ${filmed.length}개만 실었다 — 나머지 씬의 나레이션은 TTS 가 맡는다.
대사 원문은 \`scenes.js\` 가 정본이다.
`;
}

m += `
## 오늘 찍을 것 (한눈에)

| 파일명 | 샷 | 무엇을 찍나 | 목표 길이 |
|---|---|---|---|
`;
filmed.forEach(x => {
  const kind = scast(x.s) ? "화면 녹화" : "촬영";
  m += `| \`${x.s.visual.clip}\` | 샷 ${x.no} | ${kind} — ${x.s.visual.shot} | ~${x.s.visual.takeSec || x.s.duration}초 |\n`;
});
if (VOICE) voiceShots.forEach(x => {
  const what = slide(x.s) ? "소리만 — 슬라이드 씬" : "소리만 — 생성 배경 씬";
  m += `| \`voice/s${x.no}.wav\` | 샷 ${x.no} | ${what} | ~${x.s.duration}초 |\n`;
});

m += `
> 파일은 전부 \`data/${channel}/episodes/${topic}/\` 아래의 위 경로에 **이 이름
> 그대로** 저장한다. 이름이 다르면 편집이 그 샷을 못 찾는다.

## 찍기 전에 한 번 읽기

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
`;

// visual.camera on a filmed shot → what the person holding the phone actually does (directing-grammar §4·§7, L13–L15).
const CAMERA_KR = [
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
];
const cameraLine = cam => {
  if (!cam || !cam.movement) return "";
  const hit = CAMERA_KR.find(([re]) => re.test(String(cam.movement).trim()));
  const how = hit ? hit[1] : `${cam.movement} (어휘 밖 — directing-grammar §4)`;
  const bits = [how];
  if (cam.target) bits.push(cam.target);
  if (cam.cue) bits.push(cam.cue);
  if (cam.speed && !/^(?:static|fixed|locked)/i.test(cam.movement)) bits.push(`속도 ${cam.speed}`);
  let out = `**카메라**: ${bits.join(" · ")}\n`;
  if (cam.framing || cam.end) out += `**시작 → 끝**: ${cam.framing || "(시작 그림 없음)"} → ${cam.end || "(끝 그림 없음 — 팬·달리는 걸지 않는다)"}\n`;
  return out;
};

const SIZE_KR = { els: "익스트림 롱(완전 풀)", ls: "롱·와이드", ws: "와이드", fs: "풀숏", mfs: "니숏(미디엄 풀)", ms: "미디엄",
                  mcu: "바스트(미디엄 클로즈업)", cu: "클로즈업", choker: "초커", ecu: "익스트림 클로즈업", insert: "인서트",
                  two: "투샷", three: "쓰리샷", ots: "어깨 너머", pov: "1인칭 시점", back: "뒷모습", cutaway: "컷어웨이", reaction: "리액션" };
const ANGLE_KR = { eye: "아이레벨 — 카메라를 상대 눈높이에", high: "하이 앵글(부감) — 상대 눈보다 위에서 내려다본다",
                   low: "로우 앵글(앙각) — 상대 눈보다 아래에서 올려다본다", overhead: "탑샷 — 바로 위에서 수직으로",
                   ground: "그라운드 레벨 — 지면 바로 위에서 낮게",
                   dutch: "더치 — 수평을 기울인다(장면의 불균형이 필요할 때, 이유를 샷에 적는다)" };
const shotLine = s => {
  const sh = s.shot || {}, frame = direction.framing(s), rows = selected.get(s) || {};
  const camera = {...s.visual?.camera};
  if (rows.camera) {
    camera.movement = rows.camera.id ? direction.movement(rows.camera.id) : rows.camera.value;
    camera.speed = rows.camera.speed || camera.speed;
  }
  const sz = [SIZE_KR[frame.size] || frame.size, frame.crop, SIZE_KR[frame.viewpoint] || frame.viewpoint,
    SIZE_KR[frame.arrangement] || frame.arrangement, SIZE_KR[frame.cutRole] || frame.cutRole].filter(Boolean).join(' · ');
  const an = ANGLE_KR[frame.angle] || frame.angle;
  let out = "";
  if (sh.feel) out += `**느낌**: ${sh.feel}\n`;
  else out += `**느낌**: (적히지 않음 — 스토리보드에서 shot.feel 을 먼저 적는다)\n`;
  if (sz || an) out += `**사이즈·앵글**: ${[sz, an].filter(Boolean).join(" · ")}\n`;
  const sp = sh.space || {};
  if (sp.layout || sp.facing || sp.line || sp.light) {
    const bits = [];
    if (sp.layout) bits.push(sp.layout);
    if (sp.facing) bits.push(sp.facing);
    if (sp.line) bits.push(`선: ${sp.line}`);
    if (sp.light) bits.push(sp.light);
    out += `**자리**: 카메라 기준 — ${bits.join(" · ")}\n`;
  }
  out += cameraLine(camera);
  const optics = direction.opticsWords(camera);
  if (optics) out += '**렌즈 설정** · ' + optics + '\n';
  const focus = (sh.techniques || []).find(choice => choice.id === 'camera.rack-focus');
  if (focus) out += '**초점 이동** · ' + [focus.from,focus.to].filter(Boolean).join(' → ') + (focus.on ? ' · ' + focus.on : '') + '\n';
  for (const key of ['axis','continuity','continuityChange','shotLight']) {
    if (rows[key] && rows[key].source !== 'scene') out += '**' + direction.labels[key][0] + '** · ' + rows[key].value + '\n';
  }
  if (sh.composition) {
    const composition = require("./structure-contract.js").compositionText(sh.composition);
    out += `**구도**: ${composition || sh.composition.reason || ""}\n`;
  }
  const depth = sh.depth;
  if (depth) {
    const modeLabel = { shallow: "얕은 심도", deep: "딥포커스", none: "심도 선택 없음" }[depth.mode] || depth.mode;
    out += `**심도**: ${modeLabel}${depth.reads ? ` · 읽을 정보 ${depth.reads}개` : ""}${depth.mode === "shallow" ? ` · 초점 ${depth.focus}` : depth.mode === "deep" && Array.isArray(depth.planes) ? ` · 앞에서 뒤로 ${depth.planes.join(" / ")}` : ""}\n`;
    if (depth.reason) out += `**심도 의도**: ${depth.reason}\n`;
    if (depth.mode === "shallow") out += `**심도 손잡이**: 조리개를 열거나 피사체에 붙거나 망원으로 당기거나 배경을 뒤로 뗀다 — 후보정 흐림으로 대신하지 않는다.\n`;
    if (depth.mode === "deep") out += `**심도 손잡이**: 조리개를 조이고 빛을 더 준다 — 전경·중경·원경이 한 프레임에서 같이 읽혀야 한다.\n`;
  }
  const perspective = rows.soundPerspective?.value || s.sound?.perspective || depth?.sound;
  if (perspective) out += `**소리의 원근** · ${perspective === "near" ? "인물 가까이" : "공간 전체"}\n`;
  const eye = sh.eyeline;
  if (eye) {
    out += `**시선**: ${require("./structure-contract.js").eyelineText(eye)}${eye.matchShot ? ` · 연결 컷 ${eye.matchShot}` : ""}\n`;
    if (eye.reason) out += `**시선 의도**: ${eye.reason}\n`;
    if (eye.mode !== "none" && eye.mode !== "lens") out += `**시선 기준물**: ${eye.marker || "상대 눈높이에 표식을 두고 그 방향에서 상대 대사를 읽는다."}\n`;
  }
  const coverage = sh.coverage || {};
  if (Number.isFinite(coverage.azimuth)) out += `**수평 각도**: 이 편의 축에서 ${coverage.azimuth}°\n`;
  if (coverage.action) out += `**동작에 붙일 컷**: ${coverage.action}\n`;
  const crossing = sh.lineCrossing;
  if (crossing) {
    const method = { camera_move: "카메라가 화면 안에서 선을 넘는다", subject_move: "인물 이동으로 선이 바뀐다", neutral: "중립 샷을 거친다", intentional: "혼란을 의도한다" }[crossing.method] || crossing.method;
    out += `**선 넘기**: ${method} · ${crossing.from} → ${crossing.to} · ${crossing.reason}${crossing.bridgeShot ? ` · 중립 샷 ${crossing.bridgeShot}` : ""}\n`;
  }
  const sound = s.sound?.diegetic || s.visual?.audio;
  if (sound) out += '**현장음** · ' + sound + '\n';
  return out;
};

if (VOICE) m += `
## 소리만 녹음하는 샷

찍을 화면이 없는 샷은 화면(배경 그림·슬라이드) 위에 목소리만 얹는다. **촬영 샷과
같은 자리에서 같은 마이크로 이어 녹음한다** — 자리가 바뀌면 톤이 튀어 편집에서
붙는 자리가 들린다. 샷 하나가 파일 하나이고, 문장 사이는 반 박자 쉬어 준다 —
그 쉼이 화면 전환(리빌)의 기준점이다.
`;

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
    for (const [key,row] of Object.entries(direction.base(sc))) m += '\n**' + direction.labels[key][0] + '** · ' + row.value + '\n';
    if (sc) m += `\n사건: ${sc.event || ""}${sc.charge && sc.charge.open !== undefined && sc.charge.close !== undefined ? ` · 전환: ${sc.charge.open} → ${sc.charge.close}` : ""}, ${sc.turn || ""}\n`;
  }
  const beat = { hook: "커버", hooking: "후킹", drip: "전개", result: "결과물", body: "내용", turn: "전환", cta: "마무리" }[s.beat] || s.beat || s.type;
  m += `\n#### 샷 ${no} — ${plain(s.title) || s.type} · ${beat} · ${s.duration}초\n\n`;
  if (rec(s)) {
    m += `**저장할 파일**: \`${s.visual.clip}\`\n`;
    if (scast(s) && s.visual.at) m += `**쓸 구간**: ${s.visual.at}초 — 이 구간만 영상에 들어간다\n`;
    m += `**화면**: ${s.visual.shot}\n`;
    m += `**행동**: ${s.visual.action}\n`;
    if (scast(s) && !s.visual.sync)
      m += `**말**: 녹화하면서 말하지 않아도 된다 — 이 샷의 목소리는 TTS 가 얹는다\n`;
  } else if (slide(s)) {
    m += `**저장할 파일**: \`voice/s${no}.wav\` — 소리만 녹음한다\n`;
    m += `**화면**: 슬라이드 \`${s.visual.slide.file}\` (승인 뒤 제작) — ${s.visual.slide.plan}\n`;
  } else {
    m += `**저장할 파일**: \`voice/s${no}.wav\` — 소리만 녹음한다\n`;
    m += `**화면**: 만들어 둘 배경 그림 \`${s.visual.bg}\` — 찍을 것 없다\n`;
  }
  m += shotLine(s);
  if (s.shot && s.shot.info) m += `**이 샷이 전하는 것**: ${s.shot.info}\n`;
  const caps = (s.bullets || []).filter(b => b && (b.t || b.d));
  if (caps.length)
    m += `**화면에 뜰 글자**: ${caps.map(b => [plain(b.t), b.d].filter(Boolean).join(" — ")).join(" · ")}${s.footnote ? ` · 출처 «${s.footnote}»` : ""}\n`;
  else if (s.footnote) m += `**화면에 뜰 글자**: 출처 «${s.footnote}»\n`;

  const narr = s.narration || [];
  if (!narr.length) { m += `\n**대사**: (말하지 않는다)\n`; }
  else {
    m += scast(s) && !s.visual.sync ? `\n**이 샷에 얹힐 대사** (TTS — 읽지 않아도 된다)\n\n` : `\n**대사**\n\n`;
    narr.forEach((n, k) => {
      const line = n.sub || n.tts;
      m += `${k + 1}. ${line}\n`;
      if (n.tts && n.sub && n.tts !== n.sub) m += `   <sub>읽기 — ${n.tts}</sub>\n`;
    });
  }
  if (rec(s)) m += `\n**끝나면**: 녹화 정지 → 위 파일명으로 저장\n`;
  m += `\n`;
});

m += `---

마지막 샷 뒤에는 공용 아웃트로가 자동으로 붙는다 — 찍을 것도 말할 것도 없다.
`;

fs.writeFileSync(path.join(dir, "script.md"), m);
console.log(`script.md 작성 완료 · ${m.split("\n").length}줄 · 촬영 ${filmed.length}샷` +
  (VOICE ? ` · 소리만 ${voiceShots.length}샷` : " · TTS 회차"));
