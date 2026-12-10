import { DomainError } from '../../kernel/contracts/DomainError';
import { fail, isFailure, succeed } from '../../kernel/contracts/OperationResult';
import type { OperationResult } from '../../kernel/contracts/OperationResult';

import type { RewardGrant, RewardHandler, RewardReservation } from './RewardHandler';
import type { RewardHandlerRegistry } from './RewardHandlerRegistry';

interface PreparedReward {
    readonly handler: RewardHandler;
    readonly reservation: RewardReservation;
    committed: boolean;
}

export class RewardCleanupError extends DomainError {
    public constructor(failures: readonly unknown[]) {
        super('Reward cleanup failed', 'reward-cleanup-failed');
        this.cause = new AggregateError(failures, this.message);
    }
}

export class RewardTransaction {
    public constructor(
        private readonly grants: readonly RewardGrant[],
        private readonly handlers: RewardHandlerRegistry,
    ) {}

    public async commit(): Promise<OperationResult<void>> {
        const prepared: PreparedReward[] = [];

        let result: OperationResult<void>;
        try {
            result = await this.execute(prepared);
        } catch (error: unknown) {
            if (error instanceof DomainError) {
                result = fail(error);
            } else {
                const failure = new DomainError('Reward handler failed', 'reward-handler-failed');
                failure.cause = error;
                result = fail(failure);
            }
        }

        if (isFailure(result)) {
            const failures = await this.cleanup(prepared);
            if (failures.length > 0) {
                return fail(new RewardCleanupError([result.error, ...failures]));
            }
        }
        return result;
    }

    private async execute(prepared: PreparedReward[]): Promise<OperationResult<void>> {
        for (const grant of this.grants) {
            const handler = this.handlers.get(grant.kind);
            if (handler === undefined) {
                return fail(
                    new DomainError(`奖励处理器不存在：${grant.kind}`, 'missing-reward-handler'),
                );
            }

            const result = await handler.prepare(grant);
            if (isFailure(result)) {
                return result;
            }

            prepared.push({
                handler,
                reservation: result.value,
                committed: false,
            });
        }

        for (const reward of prepared) {
            const result = await reward.handler.commit(reward.reservation);
            if (isFailure(result)) {
                return result;
            }

            reward.committed = true;
        }

        return succeed(undefined);
    }

    private async cleanup(prepared: readonly PreparedReward[]): Promise<unknown[]> {
        const failures: unknown[] = [];
        for (const { handler, reservation, committed } of [...prepared].reverse()) {
            try {
                if (committed) {
                    await handler.rollback(reservation);
                } else {
                    await handler.release?.(reservation);
                }
            } catch (error: unknown) {
                failures.push(error);
            }
        }
        return failures;
    }
}
