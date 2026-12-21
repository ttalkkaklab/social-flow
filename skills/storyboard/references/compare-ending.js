#!/usr/bin/env node
'use strict';

// The reader supplies the meaning. This check can reject a missing comparison,
// a quote absent from the cut or an unchanged outcome, never certify meaning.
const {matchesEventQuote} = require('./story-performance.js');
const {audienceEvents} = require('./story-sequences.js');
const axes = ['expectation','choice','relationship','agency','cost','setup','emotion'];
const normalize = value => typeof value==='string' ? value.normalize('NFKC').toLowerCase()
  .replace(/[\p{P}\p{Z}\s]/gu,'') : '';
const meaningful = value=>!!normalize(value) && !/^(ok|none|unknown|tbd|todo|unchanged|미정|없음|모름)$/u.test(normalize(value));
const cite = (row,quote)=>typeof quote==='string' && !!quote.trim() && row?.cues?.some(c=>matchesEventQuote(c.quote,quote));

function compareEnding({previous,rows,comparison:c}) {
  if (!c || !Array.isArray(rows) || !rows.length || !axes.includes(c.axis) ||
      ![c.before,c.after].every(meaningful) ||
      (previous ? !cite(previous,c.previous) : c.previous!==undefined)) return 'check';
  if (c.verdict==='restore') return 'restore';
  if (normalize(c.before)===normalize(c.after) || ['merge','cut'].includes(c.verdict)) return 'compare-shorter';
  if (normalize(c.after)===normalize(c.firstChange?.quote)) return 'check';
  if (c.verdict!=='keep' || !cite(rows.find(row=>row.id===c.firstChange?.id),c.firstChange?.quote)) return 'check';
  return 'protect';
}

function requireComparison(board,q,previous,rows,entry) {
  const verdict=compareEnding({previous,rows,comparison:entry.comparison});
  if (verdict!=='protect') throw Error('sequence_ending: '+q.id+' '+verdict);
  const events=audienceEvents(board);
  const needs=q.mustUnderstand ?? [], holds=q.withholdUntil ?? [];
  const reads=entry.understanding ?? [], reveals=entry.reveals ?? [];
  const quoted=(key,quote)=>matchesEventQuote(events.get(key)?.quote,quote);
  if (reads.length!==needs.length || needs.some((need,i)=>{
    const read=reads[i];
    return read?.before!==need.before || read.verdict!=='clear' || !meaningful(read.inference) ||
      read.quotes?.length!==need.evidence.length || read.quotes.some(quote=>normalize(quote)===normalize(read.inference)) || need.evidence.some((key,j)=>!quoted(key,read.quotes[j]));
  })) throw Error('sequence_understanding: cite retained cues before each decision in '+q.id);
  if (reveals.length!==holds.length || holds.some((hold,i)=>reveals[i]?.event!==hold.event ||
      reveals[i].verdict!=='held' || !quoted(hold.event,reveals[i].quote)))
    throw Error('sequence_reveal: check the first disclosure in '+q.id);
}

if (require.main===module) {
  try {
    const verdict=compareEnding(JSON.parse(require('node:fs').readFileSync(0,'utf8')));
    process.stdout.write(JSON.stringify({verdict})+'\n');
    if (verdict!=='protect') process.exitCode=1;
  } catch (error) {
    process.stderr.write(error.message+'\n');
    process.exitCode=2;
  }
}
module.exports={compareEnding,requireComparison};
