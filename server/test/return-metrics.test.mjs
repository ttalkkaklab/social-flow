import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ROUTES} from '../dist/handlers.js';

async function metric(action,data) {
  const result=await ROUTES.story_return_review({action,data});
  return JSON.parse(result.content[0].text);
}
const base={channel:'a',platform:'youtube',releaseId:'first',editionDigest:'b'.repeat(64),providerDatasetId:'export',
  definition:'v1',timeZone:'Asia/Seoul',startDate:'2026-11-01',endDate:'2026-11-07',dataThrough:'2026-11-14',
  availability:'observed',filters:{traffic:'organic'}};

test('retention comparisons require matched mature periods, exact native buckets and filters',async()=>{
  const left={...base,segment:'new',unit:'percent',positionUnit:'percent',durationMs:60000,
    position:{kind:'bucket',lower:66,upper:67,closure:'[)'},value:30};
  const compare=patch=>metric('compareRetention',{left,right:{...left,segment:'returning',value:40,...patch}});
  assert.equal((await compare({})).returningMinusNewPercentagePoints,10);
  for (const patch of [{timeZone:'UTC'},{startDate:'2026-11-02'},{endDate:'2026-11-06'},{filters:{}},
    {dataThrough:'2026-11-05'},{availability:'withdrawn'},{unit:'fraction'},{position:{kind:'point',value:66}}])
    assert.equal((await compare(patch)).status,'unavailable');
});

test('same day plays cannot replace a complete first-view cohort or certified follow-up',async()=>{
  const measure=patch=>metric('cohortRate',{cohort:{...base,metric:'new_viewer_return',numerator:8,denominator:40,...patch}});
  assert.equal((await measure({})).rate,0.2);
  for (const patch of [{denominator:0},{numerator:41},{dataThrough:'2026-11-13'},{metric:'strand_continuation'}])
    assert.equal((await measure(patch)).status,'unavailable');
});
