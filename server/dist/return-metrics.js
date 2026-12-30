import { z } from 'zod';
import { isDeepStrictEqual } from 'node:util';
const text = z.string().trim().min(1);
const day = z.string().date();
const count = z.number().int().nonnegative().safe();
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const base = z.object({
    platform: text, channel: text, releaseId: text, editionDigest: digest, providerDatasetId: text,
    definition: text, timeZone: text, startDate: day, endDate: day, dataThrough: day,
    filters: z.record(z.string()), availability: z.enum(['observed', 'missing', 'withheld', 'withdrawn']),
});
const position = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('point'), value: z.number().nonnegative().finite() }).strict(),
    z.object({ kind: z.literal('bucket'), lower: z.number().nonnegative().finite(), upper: z.number().positive().finite(),
        closure: z.enum(['[)', '[]', '(]', '()']) }).strict(),
]);
export const retentionPoint = base.extend({
    segment: z.enum(['new', 'returning']), durationMs: count.positive(), position,
    positionUnit: z.enum(['ms', 'seconds', 'percent']), unit: z.enum(['percent', 'fraction']), value: z.number().nonnegative().finite().nullable(),
}).strict();
export const cohort = base.extend({
    metric: z.enum(['new_viewer_return', 'strand_continuation']),
    numerator: count.nullable(), denominator: count.nullable(),
    followUp: z.object({ releaseId: text, editionDigest: digest, sourceUtc: z.string().datetime(),
        publicUtc: z.string().datetime(), dataThroughUtc: z.string().datetime(), certifiedLaterDate: z.literal(true) }).strict().optional(),
}).strict();
function available(row) {
    try {
        new Intl.DateTimeFormat('en', { timeZone: row.timeZone });
    }
    catch {
        return false;
    }
    return row.availability === 'observed' && row.startDate <= row.endDate && row.dataThrough >= row.endDate;
}
function positionValid(row) {
    const max = row.positionUnit === 'percent' ? 100 : row.durationMs / (row.positionUnit === 'seconds' ? 1000 : 1);
    const p = row.position;
    return p.kind === 'point' ? p.value <= max : p.lower < p.upper && p.upper <= max;
}
const unavailable = (reason) => ({ status: 'unavailable', reason });
export function compareRetention(left, right) {
    const { segment: a, value: x, dataThrough: throughA, ...first } = left;
    const { segment: b, value: y, dataThrough: throughB, ...second } = right;
    if (a === b || !isDeepStrictEqual(first, second))
        return unavailable('segment_or_window_mismatch');
    if (!available(left) || !available(right) || x === null || y === null || !positionValid(left))
        return unavailable('incomplete_or_suppressed');
    const delta = (a === 'new' ? y - x : x - y) * (left.unit === 'fraction' ? 100 : 1);
    return { status: 'observed', metric: 'retention_point', returningMinusNewPercentagePoints: delta,
        position: left.position, positionUnit: left.positionUnit, interpretation: 'Retention at the supplied position only.' };
}
export function cohortRate(row) {
    const { numerator, denominator, followUp, metric } = row;
    if (!available(row) || numerator === null || !denominator || numerator > denominator)
        return unavailable('incomplete_or_invalid_counts');
    if (metric === 'new_viewer_return') {
        if (followUp || Date.parse(row.dataThrough) - Date.parse(row.endDate) < 7 * 86400000)
            return unavailable('incomplete_entry_cohort');
    }
    else {
        if (!followUp || followUp.releaseId === row.releaseId)
            return unavailable('distinct_followup_required');
        const week = 168 * 3600000, published = Date.parse(followUp.publicUtc);
        const source = Date.parse(followUp.sourceUtc);
        const offset = published - source - week;
        const calendar = new Intl.DateTimeFormat('en-CA', { timeZone: row.timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
        const dayAt = (ms) => {
            const fields = Object.fromEntries(calendar.formatToParts(ms).map(part => [part.type, part.value]));
            return [fields.year, fields.month, fields.day].join('-');
        };
        if (row.startDate !== dayAt(source) || row.endDate !== dayAt(published + week - 1) ||
            dayAt(Date.parse(followUp.dataThroughUtc)) < row.endDate)
            return unavailable('release_date_mismatch');
        if (Math.abs(offset) > 900000 || Date.parse(followUp.dataThroughUtc) < published + week)
            return unavailable('outside_pilot_window');
    }
    return { status: 'observed', metric, numerator, denominator, rate: numerator / denominator,
        interpretation: 'Supplied matched counts only. No causal effect inferred.' };
}
