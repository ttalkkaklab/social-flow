/** Public image API contracts, checked 2026-12-22. Evidence: 7b274f7a:docs/blueprints/018-openai-images. */
export const GPT_IMAGE_MODELS = [
  'gpt-image-2.6-sunburst', 'gpt-image-2.6-flare',
  'gpt-image-2.5-sunburst', 'gpt-image-2.5-flare',
  'gpt-image-2.5-sunburst-2026-09-08', 'gpt-image-2.5-flare-2026-09-08',
  'gpt-image-2', 'gpt-image-2-2026-04-21',
  'gpt-image-1.5', 'gpt-image-1', 'gpt-image-1-mini', 'gpt-image-1.5-2025-12-16',
] as const;
export const GPT_IMAGE_QUALITIES = ['low','medium','high','auto','xhigh','max'] as const;
export const GPT_IMAGE_FORMATS = ['png','jpeg','webp','svg','gif'] as const;
const snapshots: Record<string,string> = {
  'gpt-image-2.5-sunburst-2026-09-08':'gpt-image-2.5-sunburst',
  'gpt-image-2.5-flare-2026-09-08':'gpt-image-2.5-flare',
  'gpt-image-2-2026-04-21':'gpt-image-2', 'gpt-image-1.5-2025-12-16':'gpt-image-1.5',
};
export function gptImageFamily(model: string): string {
  return Object.hasOwn(snapshots,model) ? snapshots[model] : model;
}
const common = {flexibleSize:true, transparency:'supported', fidelity:[] as string[],
  rates:{text:5,image:8,output:30}, qualities:GPT_IMAGE_QUALITIES, formats:GPT_IMAGE_FORMATS.slice(0,3),
  markup:true, complexity:false, batch:true, stored:false, encrypted:false, shutdown:null};
const v26 = {...common,formats:[...GPT_IMAGE_FORMATS],complexity:true,batch:false,encrypted:true};
export const GPT_IMAGE_CONTRACTS = {
  'gpt-image-2.6-sunburst': {...v26,stored:true},
  'gpt-image-2.6-flare': v26,
  'gpt-image-2.5-sunburst': common,
  'gpt-image-2.5-flare': common,
  'gpt-image-2': {...common, shutdown:'2027-02-10', qualities:GPT_IMAGE_QUALITIES.slice(0,4),
    transparency:'preview', markup:false, batch:false},
  'gpt-image-1.5': { shutdown: '2026-12-01', flexibleSize: false, transparency: 'supported', fidelity: ['low', 'high'], rates: { text: 5, image: 8, output: 32 } },
  'gpt-image-1': { shutdown: '2026-10-23', flexibleSize: false, transparency: 'supported', fidelity: ['low', 'high'], rates: { text: 5, image: 10, output: 40 } },
  'gpt-image-1-mini': { shutdown: '2026-12-01', flexibleSize: false, transparency: 'supported', fidelity: ['low'], rates: { text: 2, image: 2.5, output: 8 } },
} as const;
export function gptImageContract(model: string) {
  const family = gptImageFamily(model);
  return Object.hasOwn(GPT_IMAGE_CONTRACTS,family) ? GPT_IMAGE_CONTRACTS[family as keyof typeof GPT_IMAGE_CONTRACTS] : undefined;
}
export function assertImageModelAvailable(model: string, now = new Date()): void {
  const contract = gptImageContract(model);
  if (!contract) throw new Error('image_model_unsupported: ' + model);
  if (contract.shutdown && now.toISOString().slice(0, 10) >= contract.shutdown)
    throw new Error('image_model_retired: ' + model + '; select a replacement explicitly');
}
export type MlxImageFamily = 'flux-klein' | 'krea' | 'mage' | 'mage-edit' | 'qwen-2.1' | 'h3-image' | 'unknown';
export function mlxImageFamily(model = ''): MlxImageFamily {
  if (/^(?:[^/]+\/)?MiniMax-H3-Image(?:-MLX-Serve-(?:4|8)bit)?$/i.test(model)) return 'h3-image';
  if (/qwen.*image.*2[.-]1/i.test(model)) return 'qwen-2.1';
  if (/mage[-_]?flow/i.test(model)) return /edit/i.test(model) ? 'mage-edit' : 'mage';
  if (/krea[-_]?2/i.test(model)) return 'krea';
  if (/flux[.-]?2[-_]?klein/i.test(model)) return 'flux-klein';
  return 'unknown';
}
/** Unknown packs keep basic text generation, but advanced capabilities must be registered. */
export function validateMlxImageOperation(model: string | undefined, operation: 'text' | 'edit' | 'variation', args: Record<string, unknown>): void {
  const family = mlxImageFamily(model);
  if (operation === 'edit' && !['flux-klein', 'mage-edit', 'qwen-2.1', 'h3-image'].includes(family))
    throw new Error('image_operation_unsupported: select an identified editing pack');
  if (operation === 'variation' && !['flux-klein', 'krea'].includes(family))
    throw new Error('image_operation_unsupported: this pack has no verified strength-based variation');
  if (args.transparent === true && family !== 'qwen-2.1')
    throw new Error('image_transparency_unsupported: transparent requires Qwen-Image-2.1');
  const refs = Array.isArray(args.refImagePaths) ? args.refImagePaths.length : 0;
  if (refs > (family === 'qwen-2.1' || family === 'h3-image' ? 9 : 3)) throw new Error('image_reference_limit');
  if (family === 'h3-image') {
    if (args.steps !== undefined || args.transparent !== undefined || args.strength !== undefined)
      throw new Error('image_operation_unsupported: H3 Image uses its six-step schedule; omit steps, transparent and strength');
    if (operation === 'edit' && (args.width !== undefined || args.height !== undefined))
      throw new Error('image_edit_size: H3 Image takes the source dimensions; omit width and height');
  }
  if (family === 'qwen-2.1' && /turbo/i.test(model || '') && args.steps !== undefined && args.steps !== 8)
    throw new Error('image_schedule_fixed: Qwen Turbo uses its saved 8-step schedule');
}
