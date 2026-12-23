import { fasth3Lifecycle } from './fasth3-lifecycle.js';
import { higgsfieldLifecycle } from './higgsfield-lifecycle.js';
const LIFECYCLES = {
    higgsfield_scene: higgsfieldLifecycle,
    fasth3_omni_reference: fasth3Lifecycle,
};
export const lifecycleFor = (tool) => Object.hasOwn(LIFECYCLES, tool) ? LIFECYCLES[tool] : undefined;
export function lifecycleOf(plan) {
    const lifecycle = lifecycleFor(plan.tool);
    return lifecycle?.owns(plan) ? lifecycle : undefined;
}
