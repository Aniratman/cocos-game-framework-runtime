import type { RewardHandler } from './RewardHandler';
import { RewardModule } from './RewardModule';
import { RewardService } from './RewardService';
import type { RewardServiceOptions } from './RewardService';

export function installReward(
    handlers: readonly RewardHandler[],
    options?: RewardServiceOptions,
): RewardModule {
    return new RewardModule(new RewardService(handlers, options));
}

export { RewardModule } from './RewardModule';
export { RewardService, resolveRewardIdempotencyRecord } from './RewardService';
export type {
    PersistedRewardRecord,
    RewardIdempotencyStore,
    RewardRequest,
    RewardServiceOptions,
} from './RewardService';
export type { RewardGrant, RewardHandler, RewardReservation } from './RewardHandler';
