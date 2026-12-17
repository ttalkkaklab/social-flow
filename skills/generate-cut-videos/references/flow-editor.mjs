// Read-only Ego Lite probe. The report never includes account or project names,
// free text, cookies, URLs, file paths or button handles.
export async function observeFlow(page) {
  return page.evaluate(()=>{
    if (location.origin!=='https://flow.google.com') return {surface:'other'};
    const visible = el=>el.getClientRects().length>0 && getComputedStyle(el).visibility==='visible';
    const shown = selector=>[...document.querySelectorAll(selector)].filter(visible);
    const controls = shown('button,[role="button"]');
    const label = el=>el.getAttribute('aria-label') || el.innerText.trim();
    const panel = shown('[role="tabpanel"]').find(el=>/새 프로젝트|New project/i.test(el.innerText));
    const create = panel && [...panel.querySelectorAll('button')].filter(visible).filter(el=>/새 프로젝트|New project/i.test(label(el)));
    return {surface:panel?'projects':location.pathname==='/'?'home':'other_flow_page',
      accountIndicator:controls.some(el=>/^Google (계정|Account)/i.test(label(el))),
      dialog:shown('[role="dialog"]').length>0,
      composerCount:shown('[contenteditable="true"]').length,
      settingsCount:controls.filter(el=>/^(설정 트리거|Settings trigger)$/i.test(label(el))).length,
      visibleProjectLinks:panel?[...panel.querySelectorAll('a')].filter(visible).length:null,
      createOnly:!!panel && create.length===1 && panel.innerText.trim()===create[0].innerText.trim(),
      qualified:false};
  });
}

// This fixture has no submit control or external resource. Both checks run
// inside the document, including the check immediately before the local edit.
export async function rehearseFlow(page) {
  const sample = {mode:'Frames', start:'sf-fixture', seconds:4, outputs:1, sound:true,
    prompt:'Hold a tight insert. The latch lifts once. One soft click.'};
  await page.evaluate(()=>{
    if (location.href!=='about:blank' || window.opener || window!==window.top || document.body.childNodes.length)
      throw new Error('flow_fixture_requires_empty_blank_page');
    document.body.innerHTML = '<main id="flow-fixture"><select aria-label="Mode"><option>Ingredients</option><option>Frames</option></select>' +
      '<select aria-label="Start"><option></option><option>sf-fixture</option></select>' +
      '<select aria-label="Seconds"><option>8</option><option>4</option></select>' +
      '<select aria-label="Outputs"><option>2</option><option>1</option></select>' +
      '<input type="checkbox" aria-label="Sound"><div aria-label="Prompt" contenteditable="true"></div></main>';
  });
  const control = name=>'#flow-fixture [aria-label="'+name+'"]';
  if (await page.url()!=='about:blank') throw new Error('fixture_changed');
  for (const name of ['Mode','Start','Seconds','Outputs'])
    await page.selectOption(control(name),{label:String(sample[name.toLowerCase()])});
  await page.click(control('Sound'),{label:'Enable mock native sound'});
  await page.fill(control('Prompt'),sample.prompt);
  const read = async ()=>page.evaluate(()=>{
    if (location.href!=='about:blank') throw new Error('fixture_changed');
    const field = label=>{
      const matches = document.querySelectorAll('#flow-fixture [aria-label="'+label+'"]');
      if (matches.length!==1) throw new Error('ambiguous_control');
      return matches[0];
    };
    return {mode:field('Mode').value,start:field('Start').value,seconds:Number(field('Seconds').value),
      outputs:Number(field('Outputs').value),sound:field('Sound').checked,prompt:field('Prompt').innerText};
  });
  const initialMatch = JSON.stringify(await read())===JSON.stringify(sample);
  const refused = [];
  for (const field of ['Outputs','Sound','Start','Prompt']) {
    const previous = await page.evaluate(name=>{
      if (location.href!=='about:blank') throw new Error('fixture_changed');
      const el = document.querySelector('#flow-fixture [aria-label="'+name+'"]');
      const key = name==='Prompt'?'textContent':name==='Sound'?'checked':'value';
      const before = el[key];
      el[key] = name==='Outputs'?'2':name==='Sound'?false:'';
      return {key,before,name};
    },field);
    if (JSON.stringify(await read())!==JSON.stringify(sample)) refused.push(field);
    await page.evaluate(({name,key,before})=>{
      if (location.href!=='about:blank') throw new Error('fixture_changed');
      document.querySelector('#flow-fixture [aria-label="'+name+'"]')[key] = before;
    },previous);
  }
  return {fixture:true,initialMatch,refused,restored:JSON.stringify(await read())===JSON.stringify(sample),submitted:false};
}

// Replay a single synthetic request. No real quote, authorization or storage is
// accepted by the MCP server. All balances here are remaining allowances.
export function simulateFlowHold(limits, events) {
  const {quote, microUsdPerCredit, requestCredits, balance, accountCredits, episodeCredits,
    requestMicroUsd, accountMicroUsd, episodeMicroUsd, remainingAttempts} = limits;
  const ceilings = [requestCredits,balance,accountCredits,episodeCredits];
  const money = [requestMicroUsd,accountMicroUsd,episodeMicroUsd];
  if (![quote, microUsdPerCredit, remainingAttempts, ...ceilings,...money].every(n=>Number.isSafeInteger(n) && n>=0) ||
      !microUsdPerCredit || !Number.isSafeInteger(quote*microUsdPerCredit) ||
      limits.overage!==false || limits.refill!==false || limits.reconciled!==true)
    throw new Error('unbounded_fixture_quote');
  if (!remainingAttempts || quote>Math.min(...ceilings) || quote*microUsdPerCredit>Math.min(...money))
    throw new Error('fixture_budget_exceeded');
  let phase = 'reserved', held = quote, charged = 0, attempts = 0;
  for (const event of events) {
    if (event.kind==='dispatch' && phase==='reserved') {
      attempts++;
      phase='dispatching';
    } else if (event.kind==='stop' && phase==='reserved') {
      phase='released';
      held=0;
    } else if (['stop','timeout','lost'].includes(event.kind) && phase==='dispatching') {
      phase='unknown';
    } else if (event.kind==='settle' && ['dispatching','unknown'].includes(phase) &&
        Number.isSafeInteger(event.credits) && event.credits>=0 && Number.isSafeInteger(event.credits*microUsdPerCredit)) {
      charged=event.credits;
      held=0;
      phase=charged>quote?'frozen':'settled';
    } else throw new Error('invalid_fixture_transition');
  }
  return {fixture:true,phase,attempts,heldCredits:held,chargedCredits:charged,exposureMicroUsd:(held+charged)*microUsdPerCredit};
}
