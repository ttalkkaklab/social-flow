/** Translate one framed picture into the selected engine's native arguments.
 * Both character sheets and storyboard frames use this contract. */
import { basename, dirname } from 'node:path';
import { GENERATIONS_ROUTE } from './astra-genai-client.js';
import { isNativeH3Image, nativeImageRoute, H3_REFERENCE_LIMIT } from './astra-genai-native-image.js';
import { flowImageHandoff } from './flow-image.js';
import { defaultImageTier, GEMINI_IMAGE_SPECS, geminiAspectRatio, geminiPixels } from './gemini-image.js';
import { gptImageContract, mlxImageFamily } from './image-models.js';
import { IDEOGRAM_COMPOSE_STEPS, IDEOGRAM_MAX_INPUTS } from './ideogram-local.js';

export interface ImageSelection { engine: string; model?: string; quality?: string; host?: string; imageSize?: string }
export interface Picture {
  inputs: string[]; prompt: string; negativePrompt?: string; width: number; height: number;
  imageSize?: string; size?: string; file: string;
}
type Args = Record<string, unknown>;
interface Composition {
  max: number;
  defaultTier?: string;
  handoff?: typeof flowImageHandoff;
  acceptsTier?: boolean;
  fixedSize?: boolean;
  conciseIdentity?: boolean;
  prepare?: (paths: string[], folder: string) => string[];
  render: (picture: Picture) => Args;
}
const output = (file: string) => ({outputPath: dirname(file), filename: basename(file)});
const sources = ([imagePath,...refImagePaths]: string[]) => imagePath ? {imagePath, refImagePaths} : {};
const pixels = ({width,height}: Picture) => width + 'x' + height;

function gemini(model: string): Composition {
  const spec = GEMINI_IMAGE_SPECS[model];
  if (!spec) throw new Error('image_model_unsupported: ' + model);
  return {max:spec.referenceImages, acceptsTier:true, defaultTier:defaultImageTier(model), handoff:flowImageHandoff, render: p => {
    const aspectRatio = geminiAspectRatio(p.width,p.height,model);
    let imageSize = p.imageSize;
    if (p.size) {
      const exact = Object.keys(spec.outputTokens).find(tier => geminiPixels(model,aspectRatio,tier) === p.size);
      if (!exact || (imageSize && imageSize !== exact))
        throw new Error('image_size_unsupported: ' + p.size + ' does not match the selected Gemini output. Use imageSize ' +
          Object.keys(spec.outputTokens).join('/') + ' for ' + aspectRatio);
      imageSize = exact;
    }
    if (imageSize && !Object.hasOwn(spec.outputTokens,imageSize))
      throw new Error('image_size_unsupported: ' + model + ' supports ' + Object.keys(spec.outputTokens).join('/'));
    return {...output(p.file), ...sources(p.inputs), aspectRatio, ...(imageSize ? {imageSize} : {})};
  }};
}

function native(model: string): Composition {
  const h3 = isNativeH3Image(model);
  const common = h3 && nativeImageRoute(model) === GENERATIONS_ROUTE;
  const qwen = ['qwen-image-fast','qwen-image-2.1-turbo'].includes(model);
  return {max:common ? H3_REFERENCE_LIMIT : 10, conciseIdentity:qwen, render:p => ({
    ...output(p.file), ...sources(p.inputs),
    ...(h3 && !common && p.inputs.length ? sourceSize(p) : {size:pixels(p)}),
    ...(p.inputs.length ? {mode:'edit'} : {}),
    ...(p.negativePrompt && qwen ? {negativePrompt:p.negativePrompt,guidanceScale:4} : {}),
  })};
}

function sourceSize(p: Picture) {
  if (p.size) throw new Error('image_edit_size: this H3 edit uses the source dimensions. Omit size.');
  return {};
}

function mlx(model: string): Composition {
  const family = mlxImageFamily(model);
  const limits: Partial<Record<typeof family,number>> = {'qwen-2.1':10,'h3-image':10,'flux-klein':4,'mage-edit':4};
  return {max:limits[family] ?? 0, conciseIdentity:family === 'qwen-2.1', render:p => ({
    ...output(p.file), ...sources(p.inputs),
    ...(family === 'h3-image' && p.inputs.length ? sourceSize(p) : {width:p.width,height:p.height}),
  })};
}

export const COMPOSITIONS = {
  'gemini-image': gemini,
  'astra-genai-native': native,
  mlx,
  'astra-genai': () => ({max:1, render:p => ({...output(p.file), size:p.width+'*'+p.height,
    ...(p.inputs.length ? {mode:'img2img',imagePath:p.inputs[0]} : {})})}),
  'gpt-image': (model: string) => ({max:16, fixedSize:!gptImageContract(model)?.flexibleSize,
    render:p => ({savePath:p.file,size:pixels(p),...(p.inputs.length ? {
      sources:p.inputs.map((value,i)=>({kind:'path',value,role:i?'reference':'target'}))} : {})})}),
  zimage: () => ({max:0, render:p => ({...output(p.file),width:p.width,height:p.height})}),
  'ideogram-local': () => ({max:IDEOGRAM_MAX_INPUTS, render:p => ({...output(p.file),width:p.width,height:p.height,
    ...sources(p.inputs), ...(p.inputs.length ? {steps:IDEOGRAM_COMPOSE_STEPS,snapback:false} : {})})}),
  host: () => ({max:Infinity, acceptsTier:true, render:p => {
    const scale = p.imageSize ? parseInt(p.imageSize)*1024/Math.min(p.width,p.height) : 1;
    return {referenceImages:p.inputs, savePath:p.file, size:Math.round(p.width*scale)+'x'+Math.round(p.height*scale),
      ...(p.imageSize ? {imageSize:p.imageSize} : {})};
  }}),
} satisfies Record<string,(model:string)=>Composition>;

export function imageComposition(selection: ImageSelection): Composition {
  if (!Object.hasOwn(COMPOSITIONS,selection.engine)) throw new Error('image_engine_unsupported: ' + selection.engine);
  return COMPOSITIONS[selection.engine as keyof typeof COMPOSITIONS](selection.model ?? '');
}
