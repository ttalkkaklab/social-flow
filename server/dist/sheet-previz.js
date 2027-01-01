import { z } from 'zod';
const id = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,54}$/);
// Fixed-length arrays, not tuples: a tuple publishes `items` as a list, which JSON Schema 2020-12 clients refuse.
const xyz = z.array(z.number().finite()).length(3);
const metres = z.number().positive().max(20);
const dimensions = z.array(metres).length(3);
const propPart = z.object({
    name: id, shape: z.enum(['box', 'cylinder', 'sphere']), size: dimensions,
    center: xyz, rotationDeg: xyz.optional(), color: z.string().regex(/^#[a-fA-F0-9]{6}$/).optional(),
}).strict().describe('One solid in prop-local metres. Example: a book cover centred at [0,0,0.032]. Cylinders point along Z.');
const at = z.number().min(0).max(1).describe('Fraction of this preview shot, 0 opening, 1 landing.');
const version = z.number().int().positive();
const side = z.enum(['left', 'right']);
const keys = (schema) => z.array(schema).min(1).max(64);
const source = z.object({
    blend: z.string().min(1).describe('Self-contained local .blend source. The named root and descendants are copied.'),
    object: z.string().min(1).describe('Root object, at floor origin for cast or the authored origin for props.'),
}).strict();
const rig = z.object({
    head: z.string().min(1), left: z.string().min(1), right: z.string().min(1),
}).strict().describe('Head and wrist bone names on the single armature. Each wrist descends from forearm and upper arm.');
export const sheetAssetSchema = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('character'), id, version, height: metres, color: z.string().regex(/^#[a-fA-F0-9]{6}$/),
        widthScale: z.number().min(0.25).max(4).optional().describe('Width multiplier for the default mannequin, e.g. 1.1.'),
        source: source.optional(), bones: rig.optional() }).strict(),
    z.object({ kind: z.literal('prop'), id, version, size: dimensions, color: z.string().regex(/^#[a-fA-F0-9]{6}$/),
        grip: xyz.describe('Grip point in metres relative to the prop root, e.g. [0,0,0.08].'),
        source: source.optional(), parts: z.array(propPart).min(1).max(64).optional().describe('Build a compound silhouette instead of a single box. Use either parts or source.') }).strict(),
]);
const rollDeg = z.number().finite().min(-180).max(180).optional();
const cameraKey = z.union([
    z.object({ at: z.literal(0), fromShot: z.literal(true), rollDeg }).strict().describe('Frame the opening from this shot’s size, angle, viewpoint and blocked subjects.'),
    z.object({ at, position: xyz, target: xyz, lensMm: z.number().min(10).max(300), rollDeg,
        guideFrame: z.number().int().positive().optional().describe('One-based via guide on this shot. Use when extra camera keys stage holds or travel between guides.') }).strict(),
]);
const handPath = z.object({ side, keys: keys(z.object({ at, position: xyz }).strict()) }).strict();
const boneKey = z.object({
    at,
    rotationDeg: xyz.optional().describe('Local XYZ Euler delta in degrees relative to the bone rest pose.'),
    location: xyz.optional().describe('Local XYZ translation delta in armature metres relative to the bone rest pose.'),
}).strict().refine(k => k.rotationDeg !== undefined || k.location !== undefined, {
    message: 'Each boneKey requires rotationDeg or location.',
});
const boneTrack = z.object({
    bone: z.string().trim().min(1).max(64).describe('Pose bone name on the actor armature, e.g. spine, thigh.L, ear.L or tail.'),
    keys: z.array(boneKey).min(1).max(32),
}).strict();
const actor = z.object({ id, version,
    sideCropReason: z.string().trim().min(1).optional().describe('Why this actor may cross a portrait edge, such as a deliberate exit or a foreground shoulder. Other actors keep their margins.'),
    poses: z.array(z.object({ at: z.number().positive().max(1), version }).strict()).max(32).optional()
        .describe('Change to another measured pose sheet for this actor at each marked fraction. Keep a single camera and floor path.'),
    boneKeys: z.array(boneTrack).max(16).optional()
        .describe('Interpolated bone delta tracks on the active rig for continuous sitting, kneeling, head/spine bows or ear/tail acting without extra pose sheets.'),
    hands: z.array(handPath).max(2).optional(),
    via: z.array(z.object({ at, position: xyz, rotationZDeg: z.number().finite(),
        gazeTarget: id.optional().describe('Switch the eyeline to this staged actor, object or prop from this mark until the next look.') }).strict()).max(32).optional()
}).strict();
const propKey = z.discriminatedUnion('space', [
    z.object({ at, space: z.literal('world'), position: xyz, rotationDeg: xyz.optional() }).strict(),
    z.object({ at, space: z.literal('hand'), actor: id, side, rotationDeg: xyz.optional(),
        grip: xyz.optional().describe('Optional prop-local grip point [x,y,z] in metres for this hand hold; defaults to the prop sheet grip.') }).strict(),
]);
export const stagingSchema = z.object({
    cue: z.string().trim().min(1).describe('Observable trigger, e.g. Mara raises the letter.'),
    landing: z.string().trim().min(1).describe('What must be visible at the cut, e.g. the seal between both hands.'),
    weight: z.number().positive().max(1000).optional().describe('Relative share of scene/part preview time; default 1.'),
    cameraInterpolation: z.enum(['linear', 'smooth']).optional().describe('Linear for a measured truck or deliberate stops; smooth for an eased arc through intermediate marks.'),
    camera: keys(cameraKey).describe('One key at 0 for a hold. Moves start at 0 and finish at 1; add intermediate keys for a pass, reveal or change of speed. World XYZ in metres.'),
    actors: z.array(actor).max(32).describe('Sheet versions for blocked cast; optional intermediate floor marks and world-space wrist targets.'),
    props: z.array(z.object({ id, version, keys: keys(propKey),
        visibility: keys(z.object({ at, visible: z.boolean() }).strict()).optional()
            .describe('Optional stepwise render visibility, starting at 0. Omit to keep the prop visible throughout.')
    }).strict()).max(64).describe('Place each sheet prop at 0. Change space at the pickup, handover or release beat.'),
}).strict();
