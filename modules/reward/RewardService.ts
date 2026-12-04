import { DomainError } from '../../kernel/contracts/DomainError';
import type { OperationResult } from '../../kernel/contracts/OperationResult';

import type { RewardGrant, RewardHandler } from './RewardHandler';
import { RewardHandlerRegistry } from './RewardHandlerRegistry';
import { RewardResolver } from './RewardResolver';
import { RewardCleanupError, RewardTransaction } from './RewardTransaction';

export interface RewardRequest {
    readonly idempotencyKey: string;
    readonly rewards: readonly RewardGrant[];
}

export class RewardService {
    private readonly handlers: RewardHandlerRegistry;
    private readonly resolver = new RewardResolver();
    private readonly settled = new Map<string, OperationResult<void>>();
    private readonly inFlight = new Map<string, Promise<OperationResult<void>>>();

    public constructor(handlers: readonly RewardHandler[]) {
        this.handlers = new RewardHandlerRegistry(handlers);
    }

    public async grant(request: RewardRequest): Promise<OperationResult<void>> {
        const { idempotencyKey, rewards } = request;
        if (idempotencyKey.trim().length === 0) {
            return {
                ok: false,
                error: new DomainError('奖励幂等键不能为空', 'invalid-reward-key'),
            };
        }

        const previous = this.settled.get(idempotencyKey);
        if (previous !== undefined) {
            return previous;
        }

        const pending = this.inFlight.get(idempotencyKey);
        if (pending !== undefined) {
            return pending;
        }

        const transaction = new RewardTransaction(this.resolver.resolve(rewards), this.handlers);
        const grant = Promise.resolve().then(() => transaction.commit());
        this.inFlight.set(idempotencyKey, grant);
        try {
            const result = await grant;
            if (result.ok || result.error instanceof RewardCleanupError) {
                this.settled.set(idempotencyKey, result);
            }
            return result;
        } finally {
            this.inFlight.delete(idempotencyKey);
        }
    }
}
