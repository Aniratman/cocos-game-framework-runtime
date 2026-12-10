import { DomainError } from '../../kernel/contracts/DomainError';
import { fail, isFailure, succeed } from '../../kernel/contracts/OperationResult';
import type { OperationResult } from '../../kernel/contracts/OperationResult';

import type { AssetContainerService } from './AssetContainerService';

export type AssetOperationKind = 'add' | 'remove';

export interface AssetOperation {
    readonly kind: AssetOperationKind;
    readonly containerKey: string;
    readonly assetKey: string;
    readonly amount: number;
}

export class AssetTransaction {
    private static readonly queues = new WeakMap<AssetContainerService, Promise<void>>();
    private readonly operations: AssetOperation[] = [];
    private committed = false;
    private pending: Promise<OperationResult<void>> | undefined;
    private rollbackFailure: OperationResult<void> | undefined;

    public constructor(
        /** Correlation key. Separate instances with the same key are independent. */
        public readonly idempotencyKey: string,
        private readonly assets: AssetContainerService,
    ) {}

    public add(containerKey: string, assetKey: string, amount: number): void {
        this.ensureOpen();
        this.operations.push({
            kind: 'add',
            containerKey,
            assetKey,
            amount,
        });
    }

    public remove(containerKey: string, assetKey: string, amount: number): void {
        this.ensureOpen();
        this.operations.push({
            kind: 'remove',
            containerKey,
            assetKey,
            amount,
        });
    }

    public commit(): Promise<OperationResult<void>> {
        if (this.rollbackFailure !== undefined) {
            return Promise.resolve(this.rollbackFailure);
        }
        if (this.pending !== undefined) {
            return this.pending;
        }
        if (this.committed) {
            return Promise.reject(this.closedError());
        }
        // Direct container calls remain outside the transaction queue.
        const previous = AssetTransaction.queues.get(this.assets) ?? Promise.resolve();
        this.pending = previous
            .then(() => this.applyOperations())
            .finally(() => {
                this.pending = undefined;
            });
        const tail = this.pending.then(
            () => undefined,
            () => undefined,
        );
        AssetTransaction.queues.set(this.assets, tail);
        void tail.then(() => {
            if (AssetTransaction.queues.get(this.assets) === tail) {
                AssetTransaction.queues.delete(this.assets);
            }
        });
        return this.pending;
    }

    private async applyOperations(): Promise<OperationResult<void>> {
        const applied: AssetOperation[] = [];
        for (const operation of this.operations) {
            const result = await this.apply(operation, operation.kind);
            if (isFailure(result)) {
                const failures = await this.rollback(applied);
                if (failures.length === 0) {
                    return result;
                }
                const error = new DomainError(
                    'Asset transaction rollback failed',
                    'asset-transaction-rollback-failed',
                );
                error.cause = new AggregateError([result.error, ...failures]);
                this.rollbackFailure = fail(error);
                return this.rollbackFailure;
            }
            applied.push(operation);
        }
        this.committed = true;
        return succeed(undefined);
    }

    private async rollback(applied: readonly AssetOperation[]): Promise<DomainError[]> {
        const failures: DomainError[] = [];
        for (const operation of [...applied].reverse()) {
            const result = await this.apply(operation, operation.kind === 'add' ? 'remove' : 'add');
            if (isFailure(result)) {
                failures.push(result.error);
            }
        }
        return failures;
    }

    private async apply(
        operation: AssetOperation,
        kind: AssetOperationKind,
    ): Promise<OperationResult<void>> {
        const { containerKey, assetKey, amount } = operation;
        try {
            return await this.assets[kind](containerKey, assetKey, amount);
        } catch (cause: unknown) {
            const error = new DomainError('Asset operation failed', 'asset-operation-failed');
            error.cause = cause;
            return fail(error);
        }
    }

    private ensureOpen(): void {
        if (this.committed || this.pending !== undefined || this.rollbackFailure !== undefined) {
            throw this.closedError();
        }
    }

    private closedError(): DomainError {
        return new DomainError('Asset transaction is closed', 'asset-transaction-closed');
    }
}
