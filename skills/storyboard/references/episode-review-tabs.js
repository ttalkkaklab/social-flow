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

function cyclePosition(entries, limit, atEnd) {
  const seen = atEnd ? entries.at(-1) :
    entries.findLast(entry => entry.group.getBoundingClientRect().top <= limit) || entries[0];
  const shot = seen.group.open ? (atEnd ? seen.members.at(-1) :
    seen.members.findLast(item => item.node.getBoundingClientRect().top <= limit)) : undefined;
  return {seen,shot};
}

// Each shot keeps its own media controls, dialogs and anchor. Leave production
// notes and take players at their original addresses, with links to the shots.
function mountCycles(board, report, word) {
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
  const unified=report?.unified;
  const unit=unified ? word('시퀀스','Sequence') : word('사이클','Cycle');
  if (unified) nav.setAttribute('aria-label',word('시퀀스와 샷 바로가기','Sequence and shot navigation'));
  const order = report?.cycles?.flatMap(c => c.shotIds);
  const assigned = order?.length === articles.length && order.every((id,i) => shots[i].id === id);
  const cycles = assigned ? report.cycles : [{id:'unassigned',title:unit+word(' 초안 · 샷 배정 전',' draft · shots awaiting assignment'),shotIds:shots.map(s=>s.id)}];
  if (!assigned && (order || report?.issue)) {
    const warning = document.createElement('p');
    warning.className = 'cycle-issue';
    warning.textContent = word('샷 구성이 바뀌었습니다. 연결을 다시 확인해 주세요.',
      'The shot list changed. Check the references.') + (report.issue ? ' ' + report.issue : '');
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
    const scene = node.closest('[id^="scene-"]');
    const no = num(node.id.slice(5));
    if (scene) {
      const link = anchor(scene,node.id,word('샷 ','Shot ') + no);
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
    add(summary,'span','cycle-range',count + word(shots.length + '샷',shots.length + ' shots'));
    details.append(...setup);
  }
  scenes.before(list,archive);
  archive.append(scenes);
  const index = add(nav,'div','shot-nav-row cycle-index');
  add(index,'span','shot-nav-label',unit);
  const links = add(index,'div','shot-nav-links');
  const entries = [];
  for (const [i,cycle] of cycles.entries()) {
    const group = add(list,'details','cycle-band');
    group.open = true;
    group.id = (unified ? 'sequence-' : 'cycle-') + cycle.id;
    const members = cycle.shotIds.map(id => lookup.get(id));
    const head = add(group,'summary');
    if (assigned) add(head,'span','cycle-number',unit+' ' + num(i+1));
    add(head,'strong','',cycle.title);
    if (unified) for (const {id} of cycle.legacySources ?? []) {
      const bookmark=add(head,'span','');
      bookmark.id='cycle-'+id;
      bookmark.hidden=true;
    }
    const contiguous = members.every((item,j) => Number(item.no) === Number(members[0].no) + j);
    const range = contiguous ? [...new Set([members[0].no,members.at(-1).no])].join('–') :
      members.map(item => item.no).join(', ');
    add(head,'span','cycle-range',word('샷 ','Shots ') + range);
    const timing = report?.timing?.find(row=>row.id===cycle.id);
    const seconds = value=>value==null ? word('미정','Unknown') :
      Number(value.toFixed(2))+word('초','s');
    if (timing) add(head,'span','cycle-range',word('편집 예상 ','Edited estimate ')+seconds(timing.editedSeconds));
    if (cycle.phase || report?.draft && assigned) add(head,'span','cycle-phase',
      cycle.phase === 'edit' ? word('편집본','Edit') : cycle.phase === 'plan' ? word('기획','Plan') : word('초안','Draft'));
    const overview = add(group,'div','cycle-overview');
    const notes = add(overview,'div');
    add(notes,'h3','',cycle.actor || word('인물 미지정','Character not set'));
    if (unified) {
      if (cycle.legacySources?.length) {
        const history=add(notes,'details','cycle-context');
        add(history,'summary','',word('이전 기록','Original records'));
        for (const source of cycle.legacySources)
          add(history,'p','',[source.id,source.title,source.actor,source.phase,source.first+'–'+source.last].filter(Boolean).join(' · '));
      }
      if (cycle.question) add(notes,'strong','',cycle.question);
      if (cycle.purpose && cycle.purpose!==cycle.goal?.text) add(notes,'p','',cycle.purpose);
      if (cycle.stakes) add(notes,'p','',word('걸린 것 · ','At stake · ')+cycle.stakes);
      const answer=lookup.get(cycle.answerShot);
      if (answer) anchor(notes,answer.node.id,word('답이 드러나는 샷 ','Answer in shot ')+answer.no);
      else if (cycle.payoff) add(notes,'p','',word('답이 드러나는 씬 ','Answer in scene ')+cycle.payoff);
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
    const steps = add(notes,'dl','cycle-steps');
    for (const [key,label] of Object.entries(labels)) {
      const step = cycle[key];
      const row = add(steps,'div');
      const name = add(row,'dt','',label);
      const start = timing?.steps[key]?.start;
      if (start!=null) add(name,'span','cycle-range',' +'+seconds(start));
      for (const id of step?.shots || []) {
        const ref = lookup.get(id);
        if (ref) anchor(name,ref.node.id,word('샷 ','Shot ') + ref.no);
      }
      add(row,'dd','',step?.text || word('미작성','Not set'));
    }
    for (const gap of report?.choiceGaps || []) {
      if (gap.cycle !== cycle.id) continue;
      const note = add(notes,'p','cycle-issue');
      const ref = lookup.get(gap.id);
      anchor(note,ref.node.id,word('샷 ','Shot ') + ref.no);
      note.append(gap.key ? ' · ' + gap.key + word(' 앞에 어떤 단서가 필요한가요?', ' · Does this choice need an earlier cue?') :
        word(' · 선택이 드러나는 대사나 행동을 연결해 주세요.', ' · Identify the line or action that carries the choice.'));
    }
    const cues = report?.viewerLinks?.filter(({from,to}) => cycle.shotIds.includes(to.id || from.id));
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
          if (ref) anchor(row,ref.node.id,word('샷 ','Shot ') + ref.no);
          row.append(' ' + (end.text || end.key));
        }
        add(row,'small','',state === 'planned' ? word(' · 대본 기준',' · Script only') :
          state === 'verify_playback' ? word(' · 영상에서 확인',' · Verify in playback') :
          state === 'check_read_window' ? word(' · 단서가 보이는 시간 확인',' · Check cue timing') :
          word(' · 연결 확인',' · Check link') + ' (' + state + ')');
      }
    }
    const next = cycles[i+1];
    if (next) anchor(notes,(unified ? 'sequence-' : 'cycle-') + next.id,(unified ? word('다음 시퀀스 · ','Next sequence · ') : word('다음 사이클 · ','Next cycle · ')) + next.title + ' →').className = 'cycle-next';
    const flow = add(overview,'div','cycle-flow');
    add(flow,'h3','',word('샷별 시청자 감정','Viewer feeling by shot'));
    const body = add(group,'div','cycle-shots');
    if (!assigned) {
      const fold = document.createElement('details');
      fold.className = 'cycle-draft';
      add(fold,'summary','',word('연출 메모와 시청자 감정','Direction notes and viewer feelings'));
      overview.before(fold);
      fold.append(overview);
    }
    for (const ref of members) {
      body.append(ref.node);
      const shot = ref.shot;
      const meta = add(ref.node.querySelector('.scene-head') || ref.node,'span','cycle-meta');
      anchor(meta,group.id,assigned ? unit+' ' + num(i+1) : cycle.title);
      if (ref.scene) anchor(meta,ref.scene.id,word('제작 자료','Production'));
      const proven = Object.keys(labels).filter(key => cycle[key]?.shots.includes(shot.id));
      if (proven.length) {
        const evidence = document.createElement('div');
        evidence.className = 'cycle-evidence';
        for (const key of proven) {
          const tag = add(evidence,'span','',labels[key]);
          tag.title = cycle[key].text;
        }
        ref.node.querySelector('.viewer-intent')?.before(evidence);
      }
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
      add(desc,'b','',[word('샷 ','Shot ') + ref.no,shot.cutCode].filter(Boolean).join(' · '));
      desc.append(feel(shot));
    }
    const jump = anchor(links,group.id,num(i+1));
    jump.title = cycle.title;
    jump.setAttribute('aria-label',unit+' ' + (i+1) + ' · ' + cycle.title);
    const strip = add(nav,'div','shot-nav-row cycle-index cycle-members');
    add(strip,'span','shot-nav-label',word('샷','Shot'));
    const numbers = add(strip,'div','shot-nav-links');
    for (const ref of members) ref.jump = anchor(numbers,ref.node.id,ref.no);
    strip.hidden = i > 0;
    entries.push({jump,group,strip,members});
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
  let current = entries[0], currentShot, frame;
  current.jump.setAttribute('aria-current','location');
  function track() {
    frame = 0;
    if (!nav.offsetHeight) return;
    const limit = nav.getBoundingClientRect().bottom + 32;
    const atEnd = window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
    const {seen,shot} = cyclePosition(entries,limit,atEnd);
    if (seen === current && shot === currentShot) return;
    currentShot?.jump.removeAttribute('aria-current');
    currentShot = shot;
    shot?.jump.setAttribute('aria-current','location');
    if (current) current.strip.hidden = true;
    seen.strip.hidden = false;
    current?.jump.removeAttribute('aria-current');
    current = seen;
    seen.jump.setAttribute('aria-current','location');
    for (const item of [seen.jump,shot?.jump].filter(Boolean)) {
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
  schedule();
}

function mountEpisodeStages({cards, byShot, content, storyLang}) {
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
  if (episodeTitle && (!episodeTitle.textContent.trim() || episodeTitle.textContent.includes('{{'))) {
    const draftTitle = /^# (.+)$/m.exec(data.synopsis || data.scenario || '');
    episodeTitle.textContent = draftTitle?.[1] || word('에피소드 스토리','Episode story');
    document.title = episodeTitle.textContent;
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
      term.textContent = word(item.ko,item.term);
      use.textContent = word(item.koUse,item.use);
      terms.append(term,use);
    }
    settings.prepend(terms);
  }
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
    const label = word(tab.ko,tab.en), icon = icons[i];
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
    action.hidden = i >= actions.length || !data.storyRevision || (i === 1 && !data.boardRevision);
    if (!action.hidden) {
      next.firstElementChild.textContent = actions[i];
      next.dataset.target = String(i + 1);
    }
    panels.forEach((panel,n) => {
      panel.hidden = n !== i;
      tabs[n].setAttribute('aria-selected',String(n === i));
      tabs[n].tabIndex = n === i ? 0 : -1;
    });
    if (i === 1) {
      const bar = board.querySelector('.shot-nav');
      if (bar?.offsetHeight) document.documentElement.style.setProperty('--shot-nav-offset',(bar.offsetHeight + 24) + 'px');
    }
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
    if (!target || tab >= 0) return;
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
  const unit = byShot ? word('샷','Shot') : word('씬','Scene');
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
  mountCycles(board,data.storyCycles,word);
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
