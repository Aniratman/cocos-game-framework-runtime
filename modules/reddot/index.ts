import { RedDotModule } from './RedDotModule';
import type { RedDotService } from './RedDotService';

export function installRedDot(service: RedDotService): RedDotModule {
    return new RedDotModule(service);
}

export { RedDotBinding } from './RedDotBinding';
export { RedDotModule } from './RedDotModule';
export { RedDotService } from './RedDotService';
export type { RedDotPersistence } from './RedDotPersistence';
export type { RedDotServiceOptions, RedDotSnapshot } from './RedDotService';
export type { RedDotAggregation, RedDotDefinition, RedDotMode, RedDotState } from './RedDotState';
