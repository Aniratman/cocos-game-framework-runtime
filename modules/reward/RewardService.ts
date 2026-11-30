import { DomainError } from '../../kernel/contracts/DomainError';
import type { OperationResult } from '../../kernel/contracts/OperationResult';

import type { RewardGrant, RewardHandler } from './RewardHandler';
import { RewardHandlerRegistry } from './RewardHandlerRegistry';
import { RewardResolver } from './RewardResolver';
import { RewardTransaction } from './RewardTransaction';

export interface RewardRequest {
    readonly idempotencyKey: string;
    readonly rewards: readonly RewardGrant[];
}

export class RewardService {
    private readonly handlers: RewardHandlerRegistry;
    private readonly resolver = new RewardResolver();
    private readonly completed = new Map<string, OperationResult<void>>();

    public constructor(handlers: readonly RewardHandler[]) {
        this.handlers = new RewardHandlerRegistry(handlers);
    }

    public async grant(request: RewardRequest): Promise<OperationResult<void>> {
        if (request.idempotencyKey.trim().length === 0) {
            return {
                ok: false,
                error: new DomainError('奖励幂等键不能为空', 'invalid-reward-key'),
            };
        }

        const previous = this.completed.get(request.idempotencyKey);
        if (previous !== undefined) {
            return previous;
        }

        const transaction = new RewardTransaction(
            this.resolver.resolve(request.rewards),
            this.handlers,
        );
        const result = await transaction.commit();
        if (result.ok) {
            this.completed.set(request.idempotencyKey, result);
        }
        return result;
    }
}
