import type { RewardHandler } from './RewardHandler';
import { RewardModule } from './RewardModule';
import { RewardService } from './RewardService';

export function installReward(handlers: readonly RewardHandler[]): RewardModule {
    return new RewardModule(new RewardService(handlers));
}

export { RewardModule } from './RewardModule';
export { RewardService } from './RewardService';
export type { RewardRequest } from './RewardService';
export type { RewardGrant, RewardHandler, RewardReservation } from './RewardHandler';
