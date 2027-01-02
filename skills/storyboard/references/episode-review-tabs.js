'use strict';

function shotPromptItems(visual, includeVideo, word) {
  const drafts = visual.imagePromptDrafts || {};
  const items = [
    [word('샷 시작 이미지 초안','Shot opening image draft'),drafts.start],
    [word('샷 종료 이미지 초안','Shot closing image draft'),drafts.end],
    [word('씬 시작 이미지 초안','Scene opening image draft'),drafts.scene_start],
    [word('씬 종료 이미지 초안','Scene closing image draft'),drafts.scene_end],
    [word('샷 참조 이미지 초안','Shot reference image draft'),drafts.shot_reference],
    [word('생성한 시작 이미지 프롬프트','Generated opening image prompt'),visual.bgPrompt],
    [word('생성한 종료 이미지 프롬프트','Generated closing image prompt'),visual.endPrompt],
    ...(visual.guideFrames || []).map((frame,i) => [word('보조 구도 이미지','Guide image') + ' · ' + (frame.id || i+1),frame.prompt]),
    [word('영상 프롬프트','Video prompt'),includeVideo && (visual.video?.prompt || visual.video?.speechBinding?.videoPrompt || visual.prompt)],
    [word('말하는 클립 프롬프트','Speech-clip prompt'),includeVideo && visual.clip?.prompt]
  ];
  return items.filter(([,text]) => typeof text === 'string' && text.trim());
}
function showReturnViewing(story, report, word) {
  if (!report) return;
  const panel = document.createElement('details');
  panel.className = 'ep-prose ep-promises';
  story.append(panel);
  const add = (tag,value)=>{
    const element = document.createElement(tag);
    element.textContent = value;
    panel.append(element);
    return element;
  };
  const label = {
    mapped:word('연결됨','Mapped'), pending:word('확인 전','Pending'), unchecked:word('미확인','Unchecked'),
    removed:word('누락','Removed'), present:word('확인함','Present'), stale:word('다시 확인','Recheck'),
    recognition:word('익숙한 행동','Recognition'), change:word('이번 변화','Change'),
    matched:word('원문 일치','Source matched'),unverified:word('출처 미확인','Unverified')
  };
  add('summary',word('다시 찾아올 이유','Why come back?')+' · '+report.motives.map(m=>word(m.ko,m.en)).join(' + '));
  add('p',report.review ? word('독립 검증 보류','Verification pending') : word('작가의 예상 · 실제 재방문 미측정','Author hypothesis · return not measured'));
  for (const motive of report.motives) add('h3',word(motive.question.ko,motive.question.en));
  add('p',word('반복할 경험','Repeat')+' · '+report.plan.repeat);
  add('p',word('이번 편의 변화','Variation')+' · '+report.plan.variation);
  add('p',report.plan.reason).className='ep-stage-question';
  for (const a of report.anchors) {
    add('h3',[label[a.role],word('비트 ','Beat ')+a.beat,...a.eventKeys,...a.shotIds,label[a.status]].join(' · '));
    add('p',a.sourcePassage);
    if (a.performedPassage && a.performedPassage!==a.sourcePassage) add('p',word('연출','Performed')+' · '+a.performedPassage);
  }
  if (report.plan.callback) add('p',report.plan.callback.episode+' · '+label[report.history.status]);
  for (const cut of report.deliveries) add('p',[cut.platform,label[cut.status],...cut.roles.map(r=>label[r.role]+' '+label[r.status])].join(' · '));
  for (const f of report.findings) add('p',f.code+' · '+f.repair).className='ep-promise-finding';
}

function showPromises(story, report, cards, word) {
  if (!report || report.status === 'not_recorded') return;
  const add = (parent,tag,value) => {
    const node = document.createElement(tag);
    node.textContent = value;
    parent.append(node);
    return node;
  };
  const labels = {
    main:word('이번 화의 질문','Episode question'),plant:word('복선','Plant'),
    setup:word('셋업','Setup'), progress:word('전개','Development'), payoff:word('페이오프','Payoff'),
    response:word('결과','Consequence'),cue:word('단서','Cue'),evidence:word('근거','Evidence'),
    cliffhanger:word('클리프행어','Cliffhanger'),arc:word('장기 복선','Series question'),
    incoming:word('이전 화','Previous episode'),incoming_arc:word('장기 복선 회수·전개','Continuing arc'),
    incoming_cliffhanger:word('이전 화 클리프행어','Previous cliffhanger'),
    supported:word('독립 검토 일치','Reader agrees'), disputed:word('검토 의견 불일치','Reader disagrees'),
    not_reviewed:word('독립 검토 전','Awaiting independent read'), stale:word('재검토 필요','Recheck'),
    linked:word('근거 연결','Evidence linked'), pending:word('샷 작성 전','Awaiting shots'), needs_attention:word('근거 확인 필요','Check evidence'),
    story:word('상세 스토리','Detailed story'),storyboard:word('스토리보드','Storyboard'),synopsis:word('시놉시스','Synopsis'),
  };
  const panel = add(story,'section','');
  panel.className = 'ep-prose ep-promises';
  add(panel,'h2',word('질문과 회수 근거','Questions and evidence'));
  add(panel,'p',[labels[report.stage],labels[report.status],labels[report.interpretation],
    word('실제 영상 미확인','Media not inspected')].join(' · ')).className = 'ep-stage-question';
  const positions = new Map(cards.map((card,index) => [card.id,index+1]));
  const loops = {...window.SB_DOC,...window.SB_SCENES_DOC}.craft?.loops;
  for (const subject of report.subjects) {
    const group = add(panel,'section','');
    const kind = labels[subject.kind] || subject.id;
    add(group,'h3',kind + ' · ' + (subject.question || subject.id));
    // Only compare an explicitly matching question. An unrelated legacy
    // device can share the same shot and keeps its own entry in the ledger.
    if (Array.isArray(loops) && subject.question) {
      const shot = role => positions.get(subject.endpoints.find(e => e.role === role)?.at);
      const open = shot('setup'), pay = shot('payoff');
      const conflict = open && pay && loops.some(l => typeof l?.what === 'string' &&
        l.what.trim() === subject.question.trim() && (Number(l.open) !== open || Number(l.pay) !== pay));
      if (conflict) add(group,'p',word('이전 복선 표와 샷 번호가 다릅니다. 현재 근거는 샷 ',
        'Earlier notes list different shots. Current evidence uses shots ') + open + ' → ' + pay).className = 'ep-promise-finding';
    }
    if (subject.reinterpretation) add(group,'p',subject.reinterpretation);
    if (subject.sourceRead) add(group,'p',word('이전 화','Previous episode') + ' · ' + labels[subject.sourceRead]);
    for (const ref of subject.endpoints) {
      const line = add(group,'p','');
      add(line,'strong',labels[ref.role] + ' ');
      add(line,'span',ref.passage || word('근거 미확인','Missing evidence'));
      for (const id of ref.shotIds || []) {
        const number = positions.get(id);
        const card = document.getElementById('shot-' + number);
        if (!number || !card) continue;
        add(line,'a',word('샷 ','Shot ') + number).href = '#shot-' + number;
        const header = card.querySelector('.scene-head');
        if (header) add(header,'span',kind + ' · ' + labels[ref.role]).className = 'ep-promise-tag';
      }
    }
    add(group,'small',[labels[subject.interpretation],subject.reason].filter(Boolean).join(' · '));
    if (subject.observations?.length) {
      const read = add(group,'details','');
      add(read,'summary',word('독립 검토 근거','Reader evidence'));
      for (const item of subject.observations) add(read,'p',item.text + ' · “' + item.quote + '”');
    }
  }
  if (report.subjects.some(s => s.kind === 'main') && !report.subjects.some(s => s.kind === 'cliffhanger'))
    add(panel,'p',word('클리프행어 없음','No cliffhanger planned'));
  for (const f of report.findings) add(panel,'p',f.where + ' · ' + f.what).className = 'ep-promise-finding';
}
// These interpretations are for the director, outside the blind reading and the prompt.
function showPacing(story, report, cards, word) {
  if (!report) return;
  function add(parent, tag, value) {
    const node = document.createElement(tag);
    if (value != null) node.textContent = value;
    parent.append(node);
    return node;
  }
  const panel = add(story,'details');
  panel.className = 'ep-prose ep-promises ep-pacing';
  const status = {revise:word('수정 필요','Revise'),reviewed:word('검토 완료','Reviewed'),provisional:word('검토 전','Provisional')};
  const labels = {micro:word('작은 변화','Change'),cycle:word('사건','Local answer'),major:word('주요 전환','Major turn')};
  add(panel,'summary',word('전개 속도와 복선 · 작가용','Pacing and subtext · writer view')+' · '+status[report.status]);
  const unit = word('초','s');
  const secs = n => Number(n.toFixed(2))+unit;
  const links = (node,ids) => {
    for (const id of ids ?? []) {
      const n = cards.findIndex(c=>c.id===id)+1;
      if (n) add(node,'a',word('샷 ','Shot ')+n).href='#shot-'+n;
    }
  };
  if (report.policy) {
    const kind = report.clock === 'measured' ? word('편집본 실측 · ','Measured edit · ')+report.source :
      report.clock === 'rehearsal' ? word('각본 예상','Rehearsal') : word('연출 예상','Board estimate');
    const policy = report.policy;
    const range = policy.cycleMinimum!=null ? secs(policy.cycleMinimum)+'–'+secs(policy.cycle) : null;
    add(panel,'p',[kind,report.profile,report.seconds == null ? word('시간 미정','Unresolved') : secs(report.seconds),
      range ? word('재생 범위 ','Playback range ')+range : word('사건 목표 ','Local target ')+secs(policy.target)].join(' · '));
    const longest = report.longest || [];
    if (longest.length) add(panel,'h3',word('변화가 가장 늦게 오는 구간','Longest waits'));
    for (const row of longest) add(panel,'p',(row.from || word('시작','Start'))+' → '+row.to+' · '+secs(row.seconds));
    for (const level of ['micro','cycle','major']) {
      const rows = report.windows.filter(r=>r.level===level);
      if (!rows.length) continue;
      const group = add(panel,'details');
      add(group,'summary',labels[level]+' · '+(level==='cycle' && range ? range : word('상한 ','Limit ')+secs(policy[level]))+' · '+rows.length);
      for (const r of rows) {
        const line = add(group,'p',(r.from || word('시작','Start'))+' → '+r.to+' · '+secs(r.seconds)+
          (r.partial ? word(' · 마지막 구간',' · Tail') : '')+(r.under ? word(' · 미달',' · Under') : r.over ? word(' · 초과',' · Over') : ''));
        if ((r.under || r.over) && !r.exception) line.className = 'ep-promise-finding';
        if (r.exception) add(line,'small',word(' 유지 근거 · ',' Held · ')+r.exception);
      }
    }
  }
  for (const f of report.findings) add(panel,'p',f.where+' · '+f.what).className='ep-promise-finding';
  for (const t of report.turns || []) {
    const section = add(panel,'section');
    const title = add(section,'h3',secs(t.seconds)+' · '+t.at+' · '+labels[t.level]);
    links(title,t.shots);
    add(section,'p',[t.question,t.stakes,t.change,t.answer,t.next].filter(Boolean).join(' → '));
    if (t.seen) add(section,'small',word('첫 독해 · ','First read · ')+[t.seen,t.interest].filter(Boolean).join(' · '));
  }
  if (report.motiveStatus==='unverified' && report.links?.length)
    add(panel,'p',word('인물이 실제로 아는 정보와 다른 선택지는 아직 검토하지 않았습니다.', 'Character knowledge and alternatives have not been reviewed.'));
  for (const row of report.motives || []) {
    const section=add(panel,'section');
    const heading=add(section,'h3',word('행동의 이유 · ','Motive · ')+row.at);
    links(heading,row.shots);
    add(section,'p',row.evidence+' → '+row.action);
    add(section,'p',row.goal+' '+row.access+' '+row.unknown);
    add(section,'p',word('설정을 빼면 · ','Remove the setup · ')+row.withoutSetup);
    if (row.seen) add(section,'p',word('첫 독해 · ','First read · ')+
      [row.seen.access,row.seen.unknown,row.seen.goal,row.seen.withoutSetup].join(' '));
  }
  for (const link of report.links || []) {
    const section = add(panel,'section');
    const heading = add(section,'h3',(link.from ?? word('첫 행동','Opening'))+' → '+link.at);
    links(heading,link.shots);
    if (link.cueAt!==link.at) add(section,'p',link.cue+' → '+link.choice);
    else if (link.choice) add(section,'p',link.choice);
    add(section,'p',link.because);
    add(section,'small',word('다음 행동까지 ','Until the next action ')+secs(link.wait));
    if (link.sharedChoice || link.confirmed===false)
      add(section,'p',word('결정 시점은 첫 관객이 짚은 행동과 대조하세요.', 'Check the decision against the action the viewer identified.'));
    else if (link.reaction && link.reaction!==link.at)
      add(section,'p',link.reaction+' → '+link.at+' · '+word('결정까지 ','Until the decision ')+secs(link.decisionWait));
    if (link.seen) add(section,'p',word('첫 독해 · ','First read · ')+link.seen);
    if (link.contested?.length) add(section,'p',word('여기서 놓친 단서 · ','Disputed here · ')+link.contested.join(', '));
    if (link.inherited?.length) add(section,'p',word('앞에서 놓친 단서 · ','Earlier dispute · ')+link.inherited.join(', '));
    if (link.sharedChoice)
      add(section,'p',word('누가 무엇을 선택했나요? 그 이유도 이 순간에 보이나요?', 'Who makes what choice? Is the reason visible in this same moment?'));
  }
  for (const row of report.unplanned || []) {
    const section=add(panel,'section');
    const heading=add(section,'h3',word('독자가 짚은 대목 · ','Reader observation · ')+row.at);
    links(heading,row.shots);
    add(section,'p',row.quote);
    add(section,'p',row.reading);
    if (row.level==='unclear')
      add(section,'small',word('이 행동을 빼도 다음 선택을 이해할 수 있나요?', 'Can the viewer follow the next choice without this gesture?'));
  }
  const comparison=report.pictures?.comparison;
  if (comparison) {
    const section=add(panel,'section');
    add(section,'h3',word('화면 전환 횟수','Changes of view'));
    add(section,'p',word('스토리보드 ','Board ')+comparison.boardChanges+' · '+word('편집본 ','Edit ')+comparison.editChanges);
    if (comparison.scope!=='order') add(section,'p',word('샷 번호가 없는 구간은 횟수만 비교했습니다.','Only counts are compared for unmapped views.'));
    for (const row of comparison.differences) {
      const heading=add(section,'h4',secs(row.start)+' – '+secs(row.end));
      links(heading,row.planned);
      if (row.shotIds) links(heading,row.shotIds.filter(Boolean));
      add(section,'p',word('이 구간에서 새로 보인 화면 · ','Views entered · ')+(row.entered.join(' → ') || word('유지','Held')));
    }
  }
  for (const row of report.pictures?.bursts || []) {
    const section = add(panel,'section');
    add(section,'h3',word('시선 이동','Changes of view')+' · '+secs(row.start)+' – '+secs(row.end));
    add(section,'p',row.views.join(' → '));
    if (row.reason) add(section,'small',row.reason);
    if (row.objection) add(section,'p',row.objection);
    for (const entry of row.evidence || [])
      add(section,'p',[entry.view,entry.time!=null && secs(entry.time),entry.cue,entry.change,entry.withoutCut,entry.difference].filter(Boolean).join(' · '));
  }
  for (const p of report.performances || []) {
    const section = add(panel,'section');
    const heading = add(section,'h3',word('연기와 소리 · ','Performance and sound · ')+p.at+' · '+p.via);
    links(heading,p.shots);
    add(section,'p',[p.trigger,p.intent,p.cue,p.response].join(' → '));
    add(section,'p',word('대사를 빼면 · ','Without the line · ')+p.withoutLine);
    if (p.noticed) add(section,'small',p.delivery+' · '+p.noticed);
  }
  for (const e of report.echoes || []) {
    const section = add(panel,'section');
    add(section,'h3',word('복선과 회수 · ','Plant and payoff · ')+e.plant+' → '+e.payoff);
    add(section,'p',e.first+' → '+e.truth);
    add(section,'p',word('연기 · ','Performance · ')+e.performance);
    if (e.reread) add(section,'small',[e.seen,e.reread].filter(Boolean).join(' → '));
  }
}

// A legacy cycle can span several scenes or end midway through one.
// Read sequence starts in playback order without migrating the saved evidence.
function reviewSequences(sequences, shots) {
  if (!sequences?.length || new Set(sequences.map(q => q?.id)).size !== sequences.length) return;
  const owners = sequences.map(q => new Set((q?.scenes || []).map(String)));
  const starts = sequences.map((q,i) => q?.fromShot != null
    ? shots.findIndex(s => s.id === q.fromShot)
    : shots.findIndex(s => owners[i].has(String(s.scene))));
  if (starts.some((at,i) => !sequences[i]?.id || (i ? at <= starts[i-1] : at !== 0))) return;
  const known = new Set(owners.flatMap(set => [...set]));
  const groups = sequences.map((q,i) => {
    const members = shots.slice(starts[i],starts[i+1]);
    // A later editorial start may leave the beginning of its scene in this range.
    const next = sequences[i+1];
    const split = next?.fromShot != null ? shots[starts[i+1]].scene : null;
    if (members.some(s => (known.size && !known.has(String(s.scene))) ||
        (q.fromShot == null && !owners[i].has(String(s.scene)) && s.scene !== split))) return;
    return {...q,shotIds:members.map(s => s.id)};
  });
  if (groups.every(Boolean)) return groups;
}

function sceneRuns(members) {
  const runs = [];
  for (const ref of members) {
    if (!runs.length || runs.at(-1).scene !== ref.scene) runs.push({scene:ref.scene,items:[]});
    runs.at(-1).items.push(ref);
  }
  return runs;
}

function cyclePosition(entries, limit, atEnd) {
  const seen = atEnd ? entries.at(-1) :
    entries.findLast(entry => entry.group.getBoundingClientRect().top <= limit) || entries[0];
  const shot = seen.group.open && !seen.body?.hidden ? (atEnd ? seen.members.at(-1) :
    seen.members.findLast(item => item.node.getBoundingClientRect().top <= limit)) : undefined;
  return {seen,shot};
}

// Each shot keeps its own media controls, dialogs and anchor. Leave production
// notes and take players at their original addresses, with links to the shots.
function mountCycles(board, report, word, mergePlans, bindTabs) {
  const scenes = board.querySelector('.review-shots');
  const nav = board.querySelector('.shot-nav');
  if (!scenes || !nav) return;
  const add = (parent,tag,cls,value) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (value != null) node.textContent = value;
    parent.append(node);
    return node;
  };
  const anchor = (parent,id,label) => {
    const link = add(parent,'a','',label);
    link.href = '#' + id;
    return link;
  };
  function markLevel(node, path) {
    if (!node) return;
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('aria-hidden','true');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('class','level-icon');
    const shape = document.createElementNS(svg.namespaceURI,'path');
    shape.setAttribute('d',path);
    svg.append(shape);
    node.prepend(svg);
  }
  const cards = [...scenes.querySelectorAll('article.scene[id^="shot-"]')];
  const source = node => window.SCENES[Number(node.id.slice(5))-1];
  const articles = cards.filter(node => source(node)?.type !== 'outro');
  if (!articles.length) { nav.remove(); return; }
  const used = new Set();
  const shots = articles.map(node => {
    const shot = source(node);
    const id = shot?.id && !used.has(shot.id) ? shot.id : '@' + node.id;
    used.add(id);
    return {...shot,id};
  });
  const feel = s => s?.shot?.feel?.trim?.() || word('감정 미작성','Feeling not set');
  for (const band of scenes.querySelectorAll('details.scene-band')) {
    const members = [...band.querySelectorAll('article.scene[id^="shot-"]')].map(source).filter(s => s && s.type !== 'outro');
    const main = band.querySelector('.scene-band-main');
    if (!members.length || !main) continue;
    const ends = [...new Set([feel(members[0]),feel(members.at(-1))])];
    add(main,'span','scene-feeling',word('시청자 감정 · ','Viewer feeling · ') + ends.join(' → '));
  }
  const order = report?.cycles?.flatMap(c => c.shotIds);
  const valid = report?.cycles?.every(c => c.shotIds?.length) && order?.length === articles.length && order.every((id,i) => shots[i].id === id);
  const structure = window.STRUCTURE?.sequences;
  const planned = report?.unified && valid ? report.cycles : reviewSequences(structure,
    shots.map((s,i) => ({id:s.id,scene:Number(articles[i].closest('[data-production-scene]')?.dataset.productionScene ?? s.scene)})));
  const unified = !!(planned || report?.unified || structure?.length);
  const unit = unified ? 'Sequence' : word('시퀀스','Sequence');
  nav.setAttribute('aria-label',unit + ', Scene, Shot');
  const assigned = !!planned || (!unified && valid);
  const cycles = planned || (assigned ? report.cycles :
    [{id:'unassigned',title:unit+word(' 초안 · 샷 배정 전',' draft · shots awaiting assignment'),shotIds:shots.map(s=>s.id)}]);
  if ((!valid && (order || report?.issue)) || (!assigned && structure?.length)) {
    const warning = document.createElement('p');
    warning.className = 'cycle-issue';
    warning.textContent = word('샷 구성이 바뀌었습니다. 연결을 다시 확인해 주세요.',
      'The shot list changed. Check the references.') + (report?.issue ? ' ' + report.issue : '');
    nav.after(warning);
  }
  const labels = {
    goal:word('인물의 목적','Goal'), attempt:word('갈등과 시도','Conflict and attempt'),
    discovery:word('단서 또는 예상 밖의 결과','Clue or unexpected result'),
    judgment:word('감정과 판단의 변화','Change of feeling and judgment'),
    choice:word('인물의 새로운 선택','New choice'),
    consequence:word('선택이 부른 사건','Consequence')
  };
  const num = n => String(n).padStart(2,'0');
  const lookup = new Map(articles.map((node,i) => {
    const scene = node.closest('[data-production-scene][id^="scene-"]');
    const no = num(node.id.slice(5));
    if (scene) {
      const link = anchor(scene,node.id,'Shot ' + no);
      link.className = 'production-shot-link';
      node.before(link);
    }
    return [shots[i].id,{node,scene,shot:shots[i],no}];
  }));
  const list = document.createElement('section');
  list.className = 'review-shots cycle-list';
  const heading = scenes.querySelector('#shots');
  if (heading) list.append(heading);
  list.id = 'cycles';
  if (report?.policy) add(list,'p','cycle-meta',word('재생 범위 ','Playback range ')+
    report.policy.minimum+'–'+report.policy.maximum+word('초','s'));
  const archive = document.createElement('details');
  archive.className = 'cycle-production';
  archive.id = 'production';
  add(archive,'summary','',word('제작 자료와 테이크','Production notes and takes'));
  const setup = [...board.querySelectorAll('header > .review-video-type, #opening-review')];
  if (setup.length) {
    const details = add(list,'details','cycle-setup');
    const summary = add(details,'summary','',word('도입부와 영상 정보','Opening and video details'));
    const count = assigned ? unit+' · '+cycles.length+' · ' : '';
    add(summary,'span','cycle-range',count + 'Shot · ' + shots.length);
    details.append(...setup);
  }
  scenes.before(list,archive);
  archive.append(scenes);
  const index = add(nav,'div','shot-nav-row cycle-index');
  add(index,'span','shot-nav-label',unit);
  const links = add(index,'div','shot-nav-links');
  const entries = [];
  const seenScenes = new Set();
  const legacy = unified && valid && !report.unified ? report.cycles : [];
  const records = new Map();
  for (const [i,c] of legacy.entries()) for (const id of c.shotIds) records.set(id,{c,i});
  const history = legacy.length ? document.createElement('details') : null;
  if (history) {
    history.className = 'cycle-production';
    add(history,'summary','',word('이전 연출 메모','Original notes') + ' · ' + legacy.length);
    archive.before(history);
  }
  const rangeOf = members => members.every((item,j) => Number(item.no) === Number(members[0].no) + j)
    ? [...new Set([members[0].no,members.at(-1).no])].join('–') : members.map(item => item.no).join(', ');
  for (const [i,cycle] of cycles.entries()) {
    const group = add(list,'details','cycle-band');
    group.open = true;
    group.id = (unified ? 'sequence-' : 'cycle-') + cycle.id;
    const members = cycle.shotIds.map(id => lookup.get(id));
    const head = add(group,'summary');
    if (assigned) markLevel(add(head,'span','cycle-number',unit+' ' + num(i+1)),
      'M2 7l10-5 10 5-10 5z M2 12l10 5 10-5 M2 17l10 5 10-5');
    const heading = add(head,'strong','',cycle.title);
    heading.setAttribute('role','heading');
    heading.setAttribute('aria-level','2');
    if (unified && !legacy.length) for (const {id} of cycle.legacySources ?? []) {
      const bookmark=add(head,'span','');
      bookmark.id='cycle-'+id;
      bookmark.hidden=true;
    }
    const runs = sceneRuns(members);
    const count = new Set(runs.map(r => r.scene).filter(Boolean)).size;
    const sceneCount = count ? (count === 1 ? '1 Scene' : count + ' Scenes') + ' · ' : '';
    add(head,'span','cycle-range',sceneCount + 'Shot ' + rangeOf(members));
    if (cycle.purpose) add(group,'p','review-purpose',cycle.purpose);
    const tabs = add(group,'div','sequence-tabs');
    tabs.setAttribute('role','tablist');
    tabs.setAttribute('aria-label',unit + ' ' + num(i+1) + ' · ' + cycle.title);
    function tab(key,label,active) {
      const button = add(tabs,'button','',label);
      const panel = add(group,'div','cycle-' + key);
      panel.id = group.id + '-' + key;
      button.id = panel.id + '-tab';
      button.type = 'button';
      button.setAttribute('role','tab');
      button.setAttribute('aria-controls',panel.id);
      button.setAttribute('aria-selected',String(active));
      button.tabIndex = active ? 0 : -1;
      panel.setAttribute('role','tabpanel');
      panel.setAttribute('aria-labelledby',button.id);
      panel.tabIndex = 0;
      panel.hidden = !active;
      return panel;
    }
    const body = tab('shots','Scenes',true);
    const fold = tab('notes',report?.unified ? word('6단계와 샷별 감정','Six steps and viewer feelings') :
      word('연출 메모와 샷별 감정','Direction notes and viewer feelings'),false);
    bindTabs(tabs);
    renderNotes(fold,head,cycle,cycles,i,unified,members,unified && !report?.unified ? null : report);
    for (const run of runs) {
      const {scene,items} = run;
      const section = add(body,'section','review-scene');
      section.id = 'review-scene-' + items[0].no;
      const number = scene?.id.slice(6);
      const info = window.STRUCTURE?.scenes?.find(s => String(s.no) === scene?.dataset.productionScene);
      const label = number ? 'Scene ' + num(number) : 'Scene —';
      const title = add(section,'header','review-scene-head');
      const name = add(title,'h3','',label + (seenScenes.has(scene) ? word(' · 계속',' · continued') : ''));
      markLevel(name,'M3 10h18v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M3 10l-1-4 18-4 1 4z M8 5l3 3 M14 3.5l3 3');
      if (scene) seenScenes.add(scene);
      name.id = section.id + '-title';
      section.setAttribute('aria-labelledby',name.id);
      add(title,'span','cycle-range','Shot ' + rangeOf(items));
      if (scene) anchor(title,scene.id,word('제작 자료와 테이크','Production notes and takes'));
      const place = [info?.place,info?.time].filter(Boolean).join(' · ');
      if (place) add(title,'span','review-setting',place);
      const synopsis = info?.summary || info?.event || info?.title;
      if (synopsis) add(title,'p','',synopsis);
      for (const plan of mergePlans) {
        const refs = plan.sourceShotIds.map(id => lookup.get(id));
        const start = items.indexOf(refs[0]);
        if (start < 0 || !refs.every((ref,i) => ref && items[start+i] === ref)) continue;
        const note = add(refs[0].node,'div','review-merge');
        refs[0].node.prepend(note);
        add(note,'strong','',word('한 샷으로 통합 검토 · ','Review as one shot · '));
        for (const [i,ref] of refs.entries()) {
          if (i) note.append(' + ');
          anchor(note,ref.node.id,'Shot '+ref.no);
        }
        note.append(word(' · 예상 '+plan.estimatedSeconds+'초',' · Estimated '+plan.estimatedSeconds+'s'));
        if (plan.provisional) add(note,'p','',word('구도를 먼저 비교하세요. 합치기 전에 storyboard_check로 이 에피소드의 길이와 화자 한도를 확인하세요.',
          'Provisional editorial comparison. Run storyboard_check on this episode to check duration and voice capacity before combining shots.'));
        else add(note,'p','',word('첫 구도를 유지하고 이후 동작은 참조 이미지와 한 프롬프트에 담습니다.',
          'Keep the opening view and describe later actions with ordered references in one prompt.'));
      }
      run.section = section;
      run.label = label;
      run.number = number;
      for (const ref of items) {
        section.append(ref.node);
        ref.run = run;
      }
    }
    for (const ref of members) {
      const shot = ref.shot;
      markLevel(ref.node.querySelector('.scene-head .scene-no'),
        'M3 9V4h5 M16 4h5v5 M21 15v5h-5 M8 20H3v-5 M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0');
      const meta = add(ref.node.querySelector('.scene-head') || ref.node,'span','cycle-meta');
      anchor(meta,group.id,assigned ? unit+' ' + num(i+1) : cycle.title);
      anchor(meta,ref.run.section.id,ref.run.label);
      const record = records.get(shot.id);
      if (record) anchor(meta,'cycle-'+record.c.id,word('이전 메모 ','Original note ')+num(record.i+1));
      const evidenceSource = record?.c || cycle;
      const proven = Object.keys(labels).filter(key => evidenceSource[key]?.shots.includes(shot.id));
      if (proven.length) {
        const evidence = document.createElement('div');
        evidence.className = 'cycle-evidence';
        for (const key of proven) {
          const text = evidenceSource[key].text;
          if (!text) add(evidence,'span','',labels[key]);
          else {
            const detail = add(evidence,'div');
            add(detail,'strong','',labels[key]);
            add(detail,'p','',text);
          }
        }
        ref.node.querySelector('.viewer-intent')?.before(evidence);
      }
    }
    const jump = anchor(links,group.id,num(i+1));
    jump.title = cycle.title;
    jump.setAttribute('aria-label',unit+' ' + (i+1) + ' · ' + cycle.title);
    const strip = add(nav,'div','shot-nav-row cycle-index cycle-members scene-index');
    add(strip,'span','shot-nav-label','Scene');
    const numbers = add(strip,'div','shot-nav-links');
    for (const run of runs) {
      run.jump = anchor(numbers,run.section.id,run.number ? num(run.number) : run.label);
      run.jump.setAttribute('aria-label',run.label + ' · ' + 'Shot ' + rangeOf(run.items));
      run.strip = add(nav,'div','shot-nav-row cycle-index cycle-members');
      run.strip.hidden = i !== 0 || run !== runs[0];
      add(run.strip,'span','shot-nav-label','Shot');
      const shotLinks = add(run.strip,'div','shot-nav-links');
      for (const ref of run.items) {
        ref.jump = anchor(shotLinks,ref.node.id,ref.no);
        ref.jump.setAttribute('aria-label','Shot ' + ref.no);
      }
    }
    strip.hidden = i > 0;
    entries.push({jump,group,strip,members,runs,body});
  }
  for (const [i,cycle] of legacy.entries()) {
    const group = add(history,'details','cycle-band');
    group.id = 'cycle-' + cycle.id;
    const head = add(group,'summary');
    add(head,'span','cycle-number',word('이전 메모 ','Original note ')+num(i+1));
    add(head,'strong','',cycle.title);
    renderNotes(group,head,cycle,legacy,i,false,cycle.shotIds.map(id=>lookup.get(id)),report);
  }
  function renderNotes(group,head,cycle,siblings,i,isSequence,members,report) {
    const timing = report?.timing?.find(row=>row.id===cycle.id);
    const seconds = value=>value==null ? word('미정','Unknown') :
      Number(value.toFixed(2))+word('초','s');
    if (timing) add(head,'span','cycle-range',word('편집 예상 ','Edited estimate ')+seconds(timing.editedSeconds));
    if (cycle.phase || report?.draft && assigned) add(head,'span','cycle-phase',
      cycle.phase === 'edit' ? word('편집본','Edit') : cycle.phase === 'plan' ? word('기획','Plan') : word('초안','Draft'));
    const overview = add(group,'div','cycle-overview');
    const notes = add(overview,'div');
    const actor = window.STORY?.cast?.find?.(person=>person.id===cycle.actor);
    add(notes,'h3','',actor?.name || cycle.actor || word('인물 미지정','Character not set'));
    if (isSequence) {
      if (cycle.legacySources?.length) {
        const history=add(notes,'details','cycle-context');
        add(history,'summary','',word('이전 기록','Original records'));
        for (const source of cycle.legacySources)
          add(history,'p','',[source.id,source.title,source.actor,source.phase,source.first+'–'+source.last].filter(Boolean).join(' · '));
      }
      if (cycle.question) add(notes,'strong','',cycle.question);
      if (cycle.stakes) add(notes,'p','',word('걸린 것 · ','At stake · ')+cycle.stakes);
      const answer=lookup.get(cycle.answerShot);
      if (answer) anchor(notes,answer.node.id,word('답이 드러나는 Shot ','Answer in Shot ')+answer.no);
      else if (cycle.payoff) add(notes,'p','',word('답이 드러나는 Scene ','Answer in Scene ')+num(cycle.payoff));
      for (const need of cycle.mustUnderstand ?? []) add(notes,'p','cycle-meta',word('선택 전에 알아야 할 것 · ','Before the decision · ')+need.fact);
      for (const hold of cycle.withholdUntil ?? []) add(notes,'p','cycle-meta',hold.event+' · '+hold.fact);
    }
    if (timing) add(notes,'p','cycle-meta',word('연기 예상 ','Performance ')+seconds(timing.plannedSeconds)+
      word(' · 원본 예상 ',' · Before trims ')+seconds(timing.rawSeconds));
    for (const finding of report?.findings || []) {
      if (finding.where!==cycle.id && !cycle.shotIds.includes(finding.where) && !finding.ids?.some(id=>cycle.shotIds.includes(id))) continue;
      const message=finding.missing?.length ? word('근거를 연결할 항목 · ','Missing evidence · ')+
        finding.missing.map(role=>labels[role]).join(', ') : finding.ko ? word(finding.ko,finding.what) : finding.what;
      add(notes,'p','cycle-issue',finding.where===cycle.id ? message : finding.where+' · '+message);
    }
    if (isSequence && report?.unified) add(notes,'h4','',word('시퀀스 6단계','Six steps in this sequence'));
    const steps = isSequence && !report?.unified ? null : add(notes,'dl','cycle-steps');
    if (steps) for (const [key,label] of Object.entries(labels)) {
      const step = cycle[key];
      const row = add(steps,'div');
      const name = add(row,'dt','',label);
      const start = timing?.steps?.[key]?.start;
      if (start!=null) add(name,'span','cycle-range',' +'+seconds(start));
      for (const id of step?.shots || []) {
        const ref = lookup.get(id);
        if (ref) anchor(name,ref.node.id,'Shot ' + ref.no);
      }
      add(row,'dd','',step?.text || word('미작성','Not set'));
    }
    for (const gap of report?.choiceGaps || []) {
      if (gap.cycle !== cycle.id) continue;
      const note = add(notes,'p','cycle-issue');
      const ref = lookup.get(gap.id);
      if (ref) anchor(note,ref.node.id,'Shot ' + ref.no);
      note.append(gap.key ? ' · ' + gap.key + word(' 앞에 어떤 단서가 필요한가요?', ' · Does this choice need an earlier cue?') :
        word(' · 선택이 드러나는 대사나 행동을 연결해 주세요.', ' · Identify the line or action that carries the choice.'));
    }
    const cues = report?.viewerLinks?.filter(({from,to}) => cycle.shotIds.includes(to.id) || cycle.shotIds.includes(from.id));
    if (cues?.length) {
      const panel = add(notes,'details','cycle-context');
      const problems = cues.filter(c => !['planned','verify_playback'].includes(c.state));
      panel.open = problems.length > 0;
      add(panel,'summary','',word('관객이 본 단서와 다음 반응','Audience cues and responses') +
        (problems.length ? word(' · 확인 필요 ',' · Check ') + problems.length : ''));
      for (const {from,to,state} of cues) {
        const row = add(panel,'p');
        for (const end of [from,to]) {
          if (end === to) row.append(' → ');
          const ref = lookup.get(end.id);
          if (ref) anchor(row,ref.node.id,'Shot ' + ref.no);
          row.append(' ' + (end.text || end.key));
        }
        add(row,'small','',state === 'planned' ? word(' · 대본 기준',' · Script only') :
          state === 'verify_playback' ? word(' · 영상에서 확인',' · Verify in playback') :
          state === 'check_read_window' ? word(' · 단서가 보이는 시간 확인',' · Check cue timing') :
          word(' · 연결 확인',' · Check link') + ' (' + state + ')');
      }
    }
    const next = siblings[i+1];
    if (next) anchor(notes,(isSequence ? 'sequence-' : 'cycle-') + next.id,(isSequence ? 'Next Sequence · ' : word('다음 메모 · ','Next note · ')) + next.title + ' →').className = 'cycle-next';
    const flow = add(overview,'div','cycle-flow');
    add(flow,'h3','',word('샷별 시청자 감정','Viewer feeling by shot'));
    for (const ref of members) {
      const shot = ref.shot;
      const link = anchor(flow,ref.node.id);
      const picture = ref.node.querySelector('.shot-media img[src],.shot-frame img[src]');
      if (picture) {
        const img = add(link,'img');
        img.loading = 'lazy';
        img.alt = '';
        img.onerror = () => { img.remove(); link.className = 'no-image'; };
        img.src = picture.src;
      } else link.className = 'no-image';
      const desc = add(link,'span');
      add(desc,'b','',['Shot ' + ref.no,shot.cutCode].filter(Boolean).join(' · '));
      desc.append(feel(shot));
    }
  }
  // Preserve the unnumbered channel sign-off, which is outside the story.
  const outro = scenes.querySelector('.review-outro');
  const signoffs = cards.filter(node => source(node)?.type === 'outro' && !outro?.contains(node));
  if (outro) signoffs.push(outro);
  for (const group of signoffs) {
    list.append(group);
    const jump = anchor(links,group.id,word('끝인사','Outro'));
    const strip = add(nav,'div','shot-nav-row cycle-index');
    strip.hidden = true;
    add(strip,'span','shot-nav-label',word('영상','Video'));
    add(strip,'span','cycle-range',group.querySelector('h3')?.textContent || word('끝인사','Outro'));
    entries.push({jump,group,strip,members:[]});
  }
  let current = entries[0], currentShot, currentScene = current.runs[0], frame;
  currentScene?.jump.setAttribute('aria-current','location');
  current.jump.setAttribute('aria-current','location');
  function track() {
    frame = 0;
    if (!nav.offsetHeight) return;
    const limit = nav.getBoundingClientRect().bottom + 32;
    const atEnd = window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
    const {seen,shot: visible} = cyclePosition(entries,limit,atEnd);
    const scene = (seen.group.open && !seen.body?.hidden && (atEnd ? seen.runs?.at(-1) :
      seen.runs?.findLast(r => r.section.getBoundingClientRect().top <= limit))) || seen.runs?.[0];
    const shot = visible?.run === scene ? visible : seen.group.open && !seen.body?.hidden ? scene?.items[0] : undefined;
    if (seen === current && shot === currentShot && scene === currentScene) return;
    currentScene?.jump?.removeAttribute('aria-current');
    if (currentScene) currentScene.strip.hidden = true;
    currentScene = scene;
    if (scene) scene.strip.hidden = false;
    currentScene?.jump.setAttribute('aria-current','location');
    currentShot?.jump.removeAttribute('aria-current');
    currentShot = shot;
    shot?.jump.setAttribute('aria-current','location');
    if (current) current.strip.hidden = true;
    seen.strip.hidden = false;
    current?.jump.removeAttribute('aria-current');
    current = seen;
    seen.jump.setAttribute('aria-current','location');
    for (const item of [seen.jump,currentScene?.jump,shot?.jump].filter(Boolean)) {
      const row = item.parentElement;
      const rect = item.getBoundingClientRect(), bounds = row.getBoundingClientRect();
      if (rect.left < bounds.left) row.scrollLeft += rect.left - bounds.left;
      if (rect.right > bounds.right) row.scrollLeft += rect.right - bounds.right;
    }
  }
  const schedule = () => { if (!frame) frame = requestAnimationFrame(track); };
  window.addEventListener('scroll',schedule,{passive:true});
  new ResizeObserver(schedule).observe(nav);
  list.addEventListener('toggle',schedule,true);
  for (const entry of entries) {
    const tabs = entry.group.querySelector(':scope > .sequence-tabs');
    tabs?.addEventListener('click',schedule);
    tabs?.addEventListener('keydown',schedule);
  }
  schedule();
}

// Keep the fragment IDs stable for offline bookmarks and older review exports.
function mountKnowledge(settings, word) {
  function element(parent, tag, text) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    parent.append(node);
    return node;
  }
  const terms = settings.querySelector('.ep-prose');
  const catalog = settings.querySelector('.view-setup-body');
  const nav = element(settings,'nav');
  const label = word('지식사전 목차','Knowledge index');
  nav.setAttribute('aria-label',label);
  const body = element(settings,'div');
  body.className = 'knowledge-body';
  const entries = [];
  function category(title,section = element(body,'section')) {
    const links = element(nav,'div');
    links.setAttribute('role','group');
    links.setAttribute('aria-label',title);
    element(links,'strong',title);
    const heading = document.createElement('h2');
    heading.textContent = title;
    section.prepend(heading);
    return {links,section};
  }
  function index(group,node,id,name) {
    node.id = 'knowledge-' + id;
    const link = element(group.links,'a',name);
    link.href = '#' + node.id;
    entries.push({node,link});
  }
  const direction = category(word('장면별 연출','Directing a scene'));
  const guide = direction.section;
  guide.className = 'direction-guide';
  element(guide,'p',word('같은 장소에서 카메라가 끊김 없이 이어지고 연기가 14초 이내라면 한 샷으로 찍습니다. 첫 구도와 이후 동작의 참조 이미지를 순서대로 놓고 프롬프트 하나에 담습니다.',
    'Keep a continuous camera take in one location together for up to 14 seconds. Order the opening frame and action references in a single prompt.'));
  function genre(id,name,rows) {
    const section = element(guide,'section');
    index(direction,section,id,name);
    element(section,'h3',name);
    const list = element(section,'dl');
    for (const [term,description] of rows) {
      element(list,'dt',term);
      element(list,'dd',description);
    }
  }
  genre('drama',word('드라마','Drama'),[
    [word('관계와 거리','Distance'),word('두 사람이 문턱을 사이에 두고 선 모습을 투 샷으로 잡습니다. 한 사람이 비켜서야 다른 사람이 들어올 수 있게 배치합니다.',
      'Frame both people across a doorway. One must step aside before the other can enter.')],
    [word('시선과 반응','Reaction'),word('“들어와도 돼요?”라는 말이 끝나도 듣는 사람을 봅니다. 손잡이를 쥔 손이 풀리고 시선이 마주칠 때까지 기다립니다.',
      'Stay on the listener after “May I come in?” Hold until their grip loosens on the door handle and their eyes meet.')],
    [word('컷을 바꿀 때','When to cut'),word('말하는 사람만 바뀌면 구도를 유지합니다. 거절을 듣고 무너지는 얼굴은 혼자 잡습니다. 손에 숨긴 열쇠가 거절의 이유라면 열쇠를 별도 인서트로 보여줍니다.',
      'Keep the frame when only the speaker changes. Hold the face that falls at the refusal alone. Cut to an insert of the hidden key if it explains the refusal.')]
  ]);
  genre('action',word('액션','Action'),[
    [word('공간과 방향','Geography'),word('와이드 샷으로 달리는 사람과 추격자, 출구를 함께 보여줍니다. 다음 구도에서도 출구를 향하는 방향을 유지합니다.',
      'Show the runner, pursuer and exit in a wide shot. Preserve the direction toward the exit across cuts.')],
    [word('동작과 결과','Cause and effect'),word('추격자가 소매를 잡자 달리던 사람이 발을 디디고 몸을 틉니다. 소매가 빠지면서 추격자의 무게가 앞으로 쏠리는 순간까지 이어 갑니다.',
      'The pursuer grabs a sleeve. The runner plants a foot and turns. Follow the release until the pursuer pitches forward.')],
    [word('컷을 바꿀 때','When to cut'),word('손이 닿고 풀리는 과정이 보이면 한 샷으로 갑니다. 접촉이 몸에 가리면 손이 보이는 각도로 바꾸고 앞 샷의 발 위치와 균형을 이어 갑니다.',
      'Hold the take if the grip and release are visible. If the body hides contact, change angle and match foot placement and balance.')]
  ]);
  if (terms) {
    body.append(terms);
    terms.id = 'knowledge-story';
    const story = category(word('이야기 구성','Story structure'),terms);
    for (const term of terms.querySelectorAll('h3')) index(story,term,term.dataset.term,term.textContent);
  }
  if (catalog) {
    body.append(catalog);
    const categories = new Map();
    for (const node of [...catalog.children]) {
      const style = node.matches('.style-card');
      const id = style ? 'style' : node.dataset.topic;
      const name = style ? word('화풍','Visual style') : node.querySelector('.kt')?.textContent;
      if (!name || !id) continue;
      const title = ['style','size','angle'].includes(id) ? word('화면 구성','Composition') :
        ['movement','focus','depth'].includes(id) ? word('카메라 연출','Camera direction') :
        word('편집과 출력','Editing and output');
      if (!categories.has(title)) categories.set(title,category(title,element(catalog,'section')));
      const group = categories.get(title);
      group.section.append(node);
      index(group,node,id,name.split(' · ')[0]);
    }
  }
  let active, frame;
  function track() {
    frame = 0;
    if (settings.hidden || !nav.offsetWidth) return;
    const top = getComputedStyle(nav).position === 'sticky' && nav.offsetWidth >= settings.clientWidth - 40 ? nav.offsetHeight : 0;
    const end = window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
    const visible = entries.filter(({node}) => node.getBoundingClientRect().top <= top + 36);
    const selected = entries.find(({node}) => node.matches(':target') && node.getBoundingClientRect().bottom > top &&
      (end || node.getBoundingClientRect().top <= top + 36));
    const current = selected || (end ? entries.at(-1) : visible.at(-1)) || entries[0];
    if (active === current) return;
    active?.link.removeAttribute('aria-current');
    active = current;
    active.link.setAttribute('aria-current','location');
    const rect = active.link.getBoundingClientRect(), bounds = nav.getBoundingClientRect();
    if (rect.left < bounds.left || rect.right > bounds.right) nav.scrollLeft += rect.left - bounds.left;
    if (rect.top < bounds.top || rect.bottom > bounds.bottom) nav.scrollTop += rect.top - bounds.top;
  }
  const schedule = () => { if (!frame) frame = requestAnimationFrame(track); };
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('hashchange',schedule);
  new ResizeObserver(schedule).observe(nav);
}

function mountShotTabs(card,word,bindTabs) {
  const head = card.querySelector(':scope > .scene-head');
  const body = card.querySelector(':scope > .shot-body');
  if (!head || !body) return;
  const intent = [...card.querySelectorAll(':scope > :is(.viewer-intent,.cycle-evidence)')];
  const hook = head.querySelectorAll('.beat-hooktype');
  if (hook.length) {
    const notes = document.createElement('div');
    notes.className = 'shot-hook-notes';
    notes.append(...hook);
    intent.push(notes);
  }
  const guide = card.querySelector(':scope > .shot-guides');
  const takes = [...card.querySelectorAll(':scope > :is(.scene-take-gallery,.production-review)')];
  const assets = [...card.children].filter(n => n.matches('.prop-shot') || n.querySelector(':scope > .shot-references img, :scope > .shot-references .shot-references__item'));
  const sections = [
    ['view',word('화면','View'),[body]],
    ['intent',word('연출 의도','Intent'),intent],
    ['guides',word('보조 구도','Guides'),guide ? [guide] : []],
    ['takes',word('테이크','Takes'),takes],
    ['assets',word('자료','Assets'),assets]
  ].filter(([, ,nodes]) => nodes.length);
  if (sections.length < 2) return;
  const list = document.createElement('div');
  list.className = 'shot-tabs';
  list.setAttribute('role','tablist');
  list.setAttribute('aria-label',head.querySelector('.scene-title')?.textContent || card.id);
  head.after(list);
  let last = list;
  for (const [key,title,nodes] of sections) {
    const button = document.createElement('button'), panel = document.createElement('div');
    panel.id = card.id + '-' + key;
    button.id = panel.id + '-tab';
    button.type = 'button';
    button.textContent = title;
    button.setAttribute('role','tab');
    button.setAttribute('aria-controls',panel.id);
    button.setAttribute('aria-selected',String(key === 'view'));
    button.tabIndex = key === 'view' ? 0 : -1;
    panel.setAttribute('role','tabpanel');
    panel.setAttribute('aria-labelledby',button.id);
    panel.className = 'shot-panel';
    panel.tabIndex = 0;
    panel.hidden = key !== 'view';
    list.append(button);
    last.after(panel);
    last = panel;
    for (const node of nodes) {
      if (node.matches('details.shot-guides,details.production-review,details.prop-shot')) {
        const group = document.createElement('div');
        group.className = node.className;
        Object.assign(group.dataset,node.dataset);
        if (node.id) group.id = node.id;
        const summary = node.querySelector(':scope > summary');
        if (summary && node.matches('.prop-shot')) {
          const title = document.createElement('strong');
          title.textContent = summary.textContent;
          group.append(title);
        }
        summary?.remove();
        group.append(...node.childNodes);
        node.remove();
        panel.append(group);
      } else panel.append(node);
    }
  }
  bindTabs(list);
}

function mountEpisodeStages({cards, byShot, content, storyLang, mergePlans, bindTabs}) {
  const board = document.getElementById('app');
  const workflow = document.createElement('section');
  board.before(workflow);
  workflow.innerHTML = '<div class="ep-heading"></div><div class="ep-tabs" role="tablist" aria-label="Episode stages"></div><section id="ep-story" class="ep-pane"></section><section id="ep-prompts" class="ep-pane"></section>';
  const heading = workflow.querySelector('.ep-heading');
  for (const node of board.querySelectorAll('header > #lang, header > .doc-kicker, header > .doc-title')) heading.append(node);
  const story = workflow.querySelector('#ep-story'), prompts = workflow.querySelector('#ep-prompts');
  const data = window.EPISODE_AUTHORING || {};
  const word = (ko,en) => document.documentElement.lang === 'ko' ? ko : en;
  const localize = s => content && typeof content.text === 'function' ? content.text(s) : s;
  const activeLang = storyLang || (content && content.language) || (window.STORY && window.STORY.language) || '';
  const activeRtl = /^(ar|he|fa|ur)(-|$)/i.test(activeLang);
  function tagContent(node) {
    if (activeLang) node.setAttribute('lang', activeLang);
    if (activeRtl) node.setAttribute('dir', 'rtl');
    return node;
  }
  const kicker = heading.querySelector('.doc-kicker');
  if (kicker?.textContent.includes('{{')) kicker.remove();
  const channel = document.querySelector('.review-sidebar .review-channel');
  if (channel?.textContent.includes('{{')) channel.remove();
  const episodeTitle = heading.querySelector('.doc-title');
  let useStageTitle = false;
  if (episodeTitle && (!episodeTitle.textContent.trim() || episodeTitle.textContent.includes('{{'))) {
    const draftTitle = /^# (.+)$/m.exec(data.synopsis || data.scenario || '');
    useStageTitle = !draftTitle;
    if (draftTitle) document.title = episodeTitle.textContent = draftTitle[1];
  }
  function prose(title, text, file, empty) {
    const section = document.createElement('section');
    section.className = 'ep-prose';
    const heading = document.createElement('h2');
    heading.textContent = title;
    section.append(heading);
    for (const paragraph of (text || empty).split(/\n\s*\n/)) {
      for (const part of paragraph.split(/\n(?=#{1,6} )|(?<=^#{1,6} .+)\n/m)) {
        const line = part.trim();
        if (!line) continue;
        const h = /^(#{1,6})\s+/.exec(line);
        const node = document.createElement(h ? 'h' + Math.min(6,h[1].length+2) : 'p');
        const raw = h ? line.slice(h[0].length) : line;
        node.textContent = text ? localize(raw) : raw;
        if (text) tagContent(node);
        section.append(node);
      }
    }
    if (data.documents?.includes(file)) {
      const link = document.createElement('a');
      link.href = './' + file;
      link.textContent = file;
      section.append(link);
    }
    story.append(section);
  }
  const plan = document.createElement('section');
  plan.className = 'ep-prose ep-stage-plan';
  const planHeading = document.createElement('h2');
  planHeading.textContent = word('스토리 5단계', 'Five story stages');
  const rows = document.createElement('ol');
  for (const field of window.STORY_STAGE_FIELDS || []) {
    const [label, question, purpose] = word(field.ko, field.en);
    const row = document.createElement('li');
    const name = document.createElement('h3');
    name.textContent = word(label + ' (' + field.en[0] + ')', label);
    const prompt = document.createElement('p');
    prompt.className = 'ep-stage-question';
    prompt.textContent = question + ' · ' + purpose;
    const answer = document.createElement('p');
    const stageVal = data.storyStages?.[field.key];
    answer.textContent = stageVal ? localize(stageVal) : word('미작성', 'Awaiting the writer');
    if (stageVal) tagContent(answer);
    row.append(name, prompt, answer);
    rows.append(row);
  }
  plan.append(planHeading, rows);
  story.append(plan);
  prose(word('시놉시스','Synopsis'), data.synopsis, 'synopsis.md', word('시놉시스 초안을 기다리고 있습니다.','Awaiting the synopsis draft.'));
  showPromises(story,data.promiseCoverage,window.SCENES || [],word);
  showReturnViewing(story,data.returnCoverage,word);
  showPacing(story,data.pacing,window.SCENES || [],word);
  if (data.editOutdated) {
    const warning = document.createElement('p');
    warning.textContent = word('현재 각본과 편집 기록을 다시 대조하세요.','Refresh the edit timing for this scenario.');
    story.append(warning);
  }
  showPacing(story,data.editPacing,window.SCENES || [],word);
  prose(word('스토리','Story'), data.scenario, 'scenario.md', word('상세 스토리를 기다리고 있습니다.','Awaiting the detailed story.'));
  const list = workflow.querySelector('.ep-tabs');
  list.setAttribute('aria-label',word('에피소드 제작 단계','Episode stages'));
  const setup = board.querySelector('.view-setup');
  const settings = document.createElement('section');
  settings.id = 'ep-settings';
  settings.className = 'view-setup';
  if (setup) settings.append(setup.querySelector('.view-setup-body'));
  if (data.storyTerms?.length) {
    const terms = document.createElement('section');
    terms.className = 'ep-prose';
    for (const item of data.storyTerms) {
      const term = document.createElement('h3'), use = document.createElement('p');
      term.dataset.term = item.term.toLowerCase().replace(/\s+/g,'-');
      term.textContent = word(item.ko,item.term);
      use.textContent = word(item.koUse,item.use);
      terms.append(term,use);
    }
    settings.prepend(terms);
  }
  mountKnowledge(settings,word);
  workflow.append(settings);
  setup?.remove();
  for (const finding of data.dialogueFindings || []) {
    const note = document.createElement('p');
    note.textContent = finding.code === 'dialogue_mismatch'
      ? [finding.scene, word('원고','Manuscript') + ' · ' + finding.manuscript.join(' / '),
        word('사건 대사','Event dialogue') + ' · ' + finding.eventText].join('\n')
      : word('대사 참조를 확인하세요','Check dialogue reference') + ' · ' + finding.key;
    note.style.whiteSpace = 'pre-line';
    story.append(note);
  }
  const panels = [story, board, prompts, settings];
  const definitions = window.EPISODE_TABS;
  const keys = definitions.map(tab => tab.id);
  const storeKey = 'social-flow.review-stage:' + new URL('.',document.baseURI).href + ':' +
    [data.stage,data.storyRevision,data.boardRevision].join(':');
  let lastViewed = 0;
  try {
    const saved = Number(localStorage.getItem(storeKey));
    if ([1,2].includes(saved)) lastViewed = saved;
  } catch { /* The offline page also works without browser storage. */ }
  if (data.stage) {
    const status = document.createElement('p');
    status.className = 'ep-workflow-status';
    const authoring = data.stage === 'prompts' ? word('프롬프트 작성','Prompt writing') :
      data.stage === 'storyboard' ? word('스토리보드 연출','Storyboard direction') :
      data.nextTask === 'story_stages' ? word('스토리 5단계 작성','Planning the five story stages') :
      data.nextTask === 'synopsis' ? word('시놉시스 작성','Synopsis writing') : word('상세 스토리 작성·검토','Detailed story writing and review');
    status.textContent = word('현재 제작 단계 · ','Current production stage · ') + authoring;
    heading.append(status);
  }
  const icons = [
    '<path d="M3 5.5c3.5-.9 6.5-.5 9 1.2 2.5-1.7 5.5-2.1 9-1.2v13c-3.5-.9-6.5-.5-9 1.2-2.5-1.7-5.5-2.1-9-1.2zM12 6.7v13"/>',
    '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 9h18M10 9v11"/>',
    '<rect x="2.5" y="4" width="19" height="16" rx="3"/><path d="m6.5 9 3.2 3-3.2 3M13 15h4"/>',
    '<path d="M5 18V5a2 2 0 0 1 2-2h12v17H7a2 2 0 1 1 0-4h12M9 8h6m-6 3h4"/>'
  ];
  const tabs = definitions.map((tab,i) => {
    // Exported episodes can still carry the previous label in their saved tab list.
    const label = tab.id === 'glossary' ? word('지식사전','Knowledge Base') : word(tab.ko,tab.en);
    const icon = icons[i];
    const button = document.createElement('button');
    button.type = 'button'; button.id = 'ep-tab-' + keys[i];
    button.innerHTML = '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + icon + '</svg>';
    button.append(label);
    button.setAttribute('role','tab'); button.setAttribute('aria-controls',panels[i].id);
    panels[i].setAttribute('role','tabpanel'); panels[i].setAttribute('aria-labelledby',button.id);
    button.onclick = () => navigate(i);
    button.onkeydown = event => {
      const next = {ArrowLeft:(i+tabs.length-1)%tabs.length, ArrowRight:(i+1)%tabs.length, Home:0, End:tabs.length-1}[event.key];
      if (next !== undefined) { event.preventDefault(); tabs[next].focus(); navigate(next); }
    };
    list.append(button); return button;
  });
  function show(i) {
    if (useStageTitle) document.title = episodeTitle.textContent = tabs[i].textContent;
    action.hidden = i >= actions.length || !data.storyRevision || (i === 1 && !data.boardRevision);
    if (!action.hidden) {
      next.firstElementChild.textContent = actions[i];
      next.setAttribute('aria-label',actions[i]);
      next.dataset.short = word('프롬프트','Prompts');
      next.dataset.target = String(i + 1);
    }
    panels.forEach((panel,n) => {
      panel.hidden = n !== i;
      tabs[n].setAttribute('aria-selected',String(n === i));
      tabs[n].tabIndex = n === i ? 0 : -1;
    });
    if (i === 1) {
      const bar = board.querySelector('.shot-nav');
      if (bar?.querySelector('.cycle-index') && action.parentNode !== bar) bar.append(action);
      if (bar?.offsetHeight) document.documentElement.style.setProperty('--shot-nav-offset',(bar.offsetHeight + 24) + 'px');
    }
    if (i !== 1 && action.parentNode !== document.body) document.body.append(action);
    if (i === 2) scheduleScene();
    if (i !== 1) board.querySelectorAll('audio,video').forEach(media => { if (!media.paused) media.pause(); });
  }
  function navigate(i) {
    if (i < 3) {
      lastViewed = i;
      try { localStorage.setItem(storeKey,String(i)); } catch { /* Storage is optional offline. */ }
    }
    location.hash = 'stage-' + keys[i];
    show(i);
  }
  function followLocation() {
    let id;
    try { id = decodeURIComponent(location.hash.slice(1)); } catch { id = ''; }
    const segment = id.startsWith('stage-') ? id.slice(6) : '';
    const legacy = {board:'storyboard',prompts:'prompt',settings:'glossary'};
    const tab = keys.indexOf(Object.hasOwn(legacy,segment) ? legacy[segment] : segment);
    // Old scene bookmarks open the first matching shot or part.
    const rawTarget = id && (document.getElementById(id) || (/^prompt-scene-\d+$/.test(id) &&
      document.querySelector('[data-prompt-scene="' + id.slice('prompt-scene-'.length) + '"]')));
    const target = id.startsWith('cycle-') && rawTarget?.closest?.('details.cycle-band') || rawTarget;
    const owner = target ? panels.findIndex(panel => panel.contains(target)) : -1;
    show(tab >= 0 ? tab : owner >= 0 ? owner : lastViewed);
    if (tab >= 0) { window.scrollTo(0,0); return; }
    if (!target) return;
    if (/^scene-\d+$/.test(id)) target.querySelector('details.scene-band')?.setAttribute('open','');
    for (let node = target; node; node = node.parentElement) {
      if (node.tagName === 'DETAILS') node.open = true;
      if (node.hidden && node.getAttribute('role') === 'tabpanel') document.getElementById(node.getAttribute('aria-labelledby'))?.click();
    }
    target.scrollIntoView({block:'start'});
    if (!target.hasAttribute('tabindex')) target.tabIndex = -1;
    target.focus({preventScroll:true});
  }
  const action = document.createElement('div');
  action.className = 'ep-actions';
  action.hidden = true;
  const next = document.createElement('button');
  next.type = 'button';
  next.className = 'ep-next';
  next.innerHTML = '<span></span><svg aria-hidden="true" focusable="false" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2 8h11m-5-5 5 5-5 5"/></svg>';
  action.append(next);
  document.body.append(action);
  const actions = [word('스토리보드 보기','Review storyboard'),word('프롬프트 보기','Review prompts')];
  next.onclick = () => {
    const i = Number(next.dataset.target);
    navigate(i);
    tabs[i].focus({preventScroll:true});
    list.scrollIntoView({block:'center'});
  };
  const title = document.createElement('h2');
  title.textContent = byShot ? word('샷별 제작 프롬프트','Shot prompts') : word('씬·파트별 제작 프롬프트','Scene and part prompts');
  prompts.append(title);
  const nav = document.createElement('nav');
  nav.className = 'shot-nav';
  nav.setAttribute('aria-label',byShot ? word('샷별 프롬프트 바로가기','Jump to shot prompts') : word('프롬프트 씬 바로가기','Prompt scenes'));
  const unit = byShot ? 'Shot' : 'Scene';
  nav.innerHTML = '<div class="shot-nav-row"><span class="shot-nav-label">' + unit + '</span><div class="shot-nav-links"></div></div>';
  const strip = nav.querySelector('.shot-nav-links');
  const entries = new Map();
  prompts.prepend(nav);
  for (const card of cards) {
    const body = document.createElement('div');
    body.className = 'scene-band-body ep-prompt-content';
    body.innerHTML = card.video;
    for (const {s,i} of card.items) {
      const items = shotPromptItems(s.visual || {},card.includeLegacy,word);
      if (!items.length) continue;
      const detail = document.createElement('section');
      detail.className = 'scene-note scene-video-prompt';
      if (!byShot) {
        const caption = document.createElement('h3');
        caption.textContent = word('샷 ','Shot ') + (i+1) + word(' 제작 프롬프트',' production prompts');
        detail.append(caption);
      }
      for (const [label,text] of items) {
        const name = document.createElement('b'), pre = document.createElement('pre');
        name.textContent = label; pre.textContent = text; detail.append(name,pre);
      }
      body.append(detail);
    }
    if (card.history) body.insertAdjacentHTML('beforeend',card.history);
    if (!body.children.length) {
      if (card.items.length && card.items.every(({s}) => s.type === 'outro' && s.scene == null)) continue;
      const pending = document.createElement('p');
      pending.textContent = word('작성된 프롬프트가 없습니다.','Awaiting prompts.');
      body.append(pending);
    }
    const target = card.node?.id || card.target;
    const scene = card.node?.closest('[id^="scene-"]')?.id.slice(6) ?? card.scene;
    const block = document.createElement('article');
    block.className = 'scene-band ep-prompt-card';
    block.id = 'prompt-' + target;
    block.tabIndex = -1;
    if (scene != null) block.dataset.promptScene = scene;
    if (card.scene != null) block.dataset.productionScene = card.scene;
    const header = document.createElement('div');
    header.className = 'scene-band-head';
    const main = document.createElement('div');
    main.className = 'scene-band-main';
    if (byShot) {
      const number = document.createElement('span');
      number.className = 'sn';
      number.innerHTML = '<small>' + unit + '</small><b>' + card.shot + '</b>';
      const context = document.createElement('span');
      context.className = 'scene-band-kicker';
      context.textContent = [scene != null && word('씬 ','Scene ') + scene,card.items[0].s.id].filter(Boolean).join(' · ');
      const summary = document.createElement('span');
      summary.className = 'scene-band-title';
      summary.textContent = card.summary || unit + ' ' + card.shot;
      main.append(context,summary);
      header.append(number,main);
    } else {
      const head = card.node.querySelector(':scope > .scene-band-head');
      for (const node of head.querySelectorAll('.scene-band-kicker, .scene-band-title, .scene-band-synopsis')) main.append(node.cloneNode(true));
      header.append(head.querySelector('.sn').cloneNode(true),main,head.querySelector('.scene-band-stats').cloneNode(true));
    }
    const key = byShot ? card.shot : scene;
    if (!entries.has(key)) {
      const link = document.createElement('a');
      link.href = '#' + block.id;
      link.textContent = byShot ? String(key).padStart(2,'0') : key;
      link.setAttribute('aria-label',unit + ' ' + key);
      link.title = main.querySelector('.scene-band-title')?.textContent.trim() || link.getAttribute('aria-label');
      strip.append(link);
      entries.set(key,{block,link});
    }
    const back = document.createElement('a'); back.href = '#' + target;
    back.textContent = byShot ? word('스토리보드에서 샷 보기','View shot on storyboard') : word('스토리보드에서 이 장면 보기','View scene on storyboard');
    body.append(back); block.append(header,body); prompts.append(block);
  }
  if (!entries.size) nav.hidden = true;
  if (!board.querySelector('details.scene-band, article.scene')) {
    const empty = document.createElement('p');
    empty.textContent = word('씬과 샷을 작성하면 여기에 표시됩니다.','Scenes and shots will appear here as they are written.');
    board.replaceChildren(empty);
  }
  if (!entries.size) {
    const empty = document.createElement('p');
    empty.textContent = word('샷을 연출한 뒤 제작 프롬프트를 작성합니다.','Production prompts follow shot direction.');
    prompts.append(empty);
  }
  mountCycles(board,data.storyCycles,word,mergePlans,bindTabs);
  if (bindTabs) for (const card of board.querySelectorAll('article.scene[data-shot-id]')) mountShotTabs(card,word,bindTabs);
  // Library copies have a different asset base URL. Fragment links belong to the visible document,
  // including when the reader copies a link or opens it in another tab.
  for (const link of document.querySelectorAll('a[href^="#"]')) {
    link.href = new URL(link.getAttribute('href'),location.href).href;
  }
  document.addEventListener('click', event => {
    const link = event.target.closest?.('a[href]');
    if (link?.hash && link.href === location.href && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      followLocation();
    }
  });
  let frame = 0, selected;
  function syncScene() {
    frame = 0;
    if (prompts.hidden) return;
    const edge = nav.getBoundingClientRect().bottom + 32;
    let active;
    for (const entry of entries.values()) {
      if (active && entry.block.getBoundingClientRect().top > edge) break;
      active = entry;
    }
    if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) active = Array.from(entries.values()).at(-1);
    if (!active || selected === active) return;
    selected?.link.removeAttribute('aria-current');
    selected = active;
    selected.link.setAttribute('aria-current','location');
    const item = selected.link.getBoundingClientRect(), bounds = strip.getBoundingClientRect();
    if (item.left < bounds.left) strip.scrollLeft += item.left - bounds.left;
    else if (item.right > bounds.right) strip.scrollLeft += item.right - bounds.right;
  }
  function scheduleScene() {
    if (!frame) frame = requestAnimationFrame(syncScene);
  }
  new ResizeObserver(() => {
    if (nav.offsetHeight) prompts.style.setProperty('--prompt-nav-offset',(nav.offsetHeight + 24) + 'px');
    scheduleScene();
  }).observe(nav);
  window.addEventListener('scroll',scheduleScene,{passive:true});
  window.addEventListener('hashchange',followLocation);
  followLocation();
}
