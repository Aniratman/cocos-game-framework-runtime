import type { RewardGrant } from './RewardHandler';

export class RewardResolver {
    public resolve(rewards: readonly RewardGrant[]): readonly RewardGrant[] {
        return rewards.map((reward) => ({ ...reward }));
    }
}
