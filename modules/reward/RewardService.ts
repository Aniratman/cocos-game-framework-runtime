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

export interface PersistedRewardRecord {
    /** Absent on records written before fingerprint tracking; such records cannot be verified. */
    readonly fingerprint?: string;
    readonly result: OperationResult<void>;
}

export interface RewardIdempotencyStore {
    /**
     * Declares that execute persists requestFingerprint and verifies it on replay.
     * Without this declaration the service cannot trust a replayed result: it only
     * accepts executions observed by the current instance and fails closed otherwise.
     */
    readonly supportsRequestFingerprint?: boolean;
    /** Commit effects and key together, or recover uncertain attempts without repeating them. */
    execute(
        key: string,
        grant: () => Promise<OperationResult<void>>,
        requestFingerprint?: string,
    ): Promise<OperationResult<void>>;
}

/**
 * Resolves a record read from persistence against the incoming request.
 * Legacy records without a fingerprint fail closed instead of replaying silently.
 */
export function resolveRewardIdempotencyRecord(
    record: PersistedRewardRecord,
    requestFingerprint: string,
): OperationResult<void> {
    if (record.fingerprint === undefined) {
        return unverifiableFailure();
    }
    return record.fingerprint === requestFingerprint ? record.result : conflictFailure();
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
    private readonly settled = new Map<string, SettledReward>();
    private readonly inFlight = new Map<string, PendingReward>();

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
        const fingerprint = fingerprintRewards(rewards);
        if (previous !== undefined) {
            return previous.fingerprint === fingerprint ? previous.result : conflictFailure();
        }

        const pending = this.inFlight.get(idempotencyKey);
        if (pending !== undefined) {
            return pending.fingerprint === fingerprint ? pending.promise : conflictFailure();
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
        let executed = false;
        const execution = Promise.resolve().then(() =>
            store === undefined
                ? transaction.commit()
                : store.execute(
                      idempotencyKey,
                      async () => {
                          executed = true;
                          return transaction.commit();
                      },
                      fingerprint,
                  ),
        );
        const grant = execution.then((result): OperationResult<void> => {
            if (store !== undefined && store.supportsRequestFingerprint !== true && !executed) {
                return unverifiableFailure();
            }
            if (result.ok || result.error instanceof RewardCleanupError) {
                this.settled.set(idempotencyKey, { fingerprint, result });
            }
            return result;
        });
        this.inFlight.set(idempotencyKey, { fingerprint, promise: grant });
        try {
            return await grant;
        } finally {
            this.inFlight.delete(idempotencyKey);
        }
    }
}

interface SettledReward {
    readonly fingerprint: string;
    readonly result: OperationResult<void>;
}

interface PendingReward {
    readonly fingerprint: string;
    readonly promise: Promise<OperationResult<void>>;
}

function fingerprintRewards(rewards: readonly RewardGrant[]): string {
    return JSON.stringify(rewards.map(({ kind, amount, id }) => [kind, amount, id ?? null]));
}

function conflictFailure(): OperationResult<never> {
    return {
        ok: false,
        error: new DomainError('奖励幂等键已被不同请求使用', 'reward-idempotency-conflict'),
    };
}

function unverifiableFailure(): OperationResult<never> {
    return {
        ok: false,
        error: new DomainError(
            '奖励幂等记录缺少请求指纹，无法确认重试请求一致',
            'reward-idempotency-unverifiable',
        ),
    };
}
