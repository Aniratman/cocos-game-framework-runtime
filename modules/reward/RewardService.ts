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

export interface RewardIdempotencyStore {
    /** Commit effects and key together, or recover uncertain attempts without repeating them. */
    execute(
        key: string,
        grant: () => Promise<OperationResult<void>>,
    ): Promise<OperationResult<void>>;
}

export interface RewardServiceOptions {
    /** Opt-in limit for the in-memory store, including in-flight grants. */
    readonly maxRetainedKeys?: number;
    /** Optional authority for deduplication across service instances and restarts. */
    readonly idempotencyStore?: RewardIdempotencyStore;
}

export class RewardService {
    private readonly handlers: RewardHandlerRegistry;
    private readonly resolver = new RewardResolver();
    private readonly settled = new Map<string, OperationResult<void>>();
    private readonly inFlight = new Map<string, Promise<OperationResult<void>>>();

    public constructor(
        handlers: readonly RewardHandler[],
        private readonly options: RewardServiceOptions = {},
    ) {
        this.handlers = new RewardHandlerRegistry(handlers);
        const limit = options.maxRetainedKeys;
        if (limit !== undefined && (!Number.isSafeInteger(limit) || limit < 1)) {
            throw new DomainError('Invalid reward retention limit', 'invalid-reward-retention');
        }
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

        const store = this.options.idempotencyStore;
        const limit = this.options.maxRetainedKeys;
        if (
            store === undefined &&
            limit !== undefined &&
            this.settled.size + this.inFlight.size >= limit
        ) {
            return {
                ok: false,
                error: new DomainError(
                    'Reward idempotency capacity reached',
                    'reward-idempotency-capacity',
                ),
            };
        }
        const transaction = new RewardTransaction(this.resolver.resolve(rewards), this.handlers);
        const grant = Promise.resolve().then(() =>
            store === undefined
                ? transaction.commit()
                : store.execute(idempotencyKey, () => transaction.commit()),
        );
        this.inFlight.set(idempotencyKey, grant);
        try {
            const result = await grant;
            if (store === undefined && (result.ok || result.error instanceof RewardCleanupError)) {
                this.settled.set(idempotencyKey, result);
            }
            return result;
        } finally {
            this.inFlight.delete(idempotencyKey);
        }
    }
}
