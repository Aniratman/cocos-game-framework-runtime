import { DomainError } from '../../kernel/contracts/DomainError';
import { fail, isFailure } from '../../kernel/contracts/OperationResult';
import type { OperationResult } from '../../kernel/contracts/OperationResult';

import type { RewardGrant, RewardHandler, RewardReservation } from './RewardHandler';
import type { RewardHandlerRegistry } from './RewardHandlerRegistry';

interface PreparedReward {
    readonly handler: RewardHandler;
    readonly reservation: RewardReservation;
}

export class RewardTransaction {
    public constructor(
        private readonly grants: readonly RewardGrant[],
        private readonly handlers: RewardHandlerRegistry,
    ) {}

    public async commit(): Promise<OperationResult<void>> {
        const prepared: PreparedReward[] = [];

        for (const grant of this.grants) {
            const handler = this.handlers.get(grant.kind);
            if (handler === undefined) {
                await this.rollbackAll([]);
                return fail(
                    new DomainError(`奖励处理器不存在：${grant.kind}`, 'missing-reward-handler'),
                );
            }

            const result = await handler.prepare(grant);
            if (isFailure(result)) {
                await this.rollbackAll([]);
                return result;
            }

            prepared.push({
                handler,
                reservation: result.value,
            });
        }

        const committed: PreparedReward[] = [];
        for (const reward of prepared) {
            const result = await reward.handler.commit(reward.reservation);
            if (isFailure(result)) {
                await this.rollbackAll(committed);
                return result;
            }

            committed.push(reward);
        }

        return {
            ok: true,
            value: undefined,
        };
    }

    private async rollbackAll(committed: readonly PreparedReward[]): Promise<void> {
        for (const reward of [...committed].reverse()) {
            await reward.handler.rollback(reward.reservation);
        }
    }
}
