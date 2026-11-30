import { DomainError } from '../../kernel/contracts/DomainError';
import { isFailure, succeed } from '../../kernel/contracts/OperationResult';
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
    private readonly operations: AssetOperation[] = [];
    private committed = false;

    public constructor(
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

    public async commit(): Promise<OperationResult<void>> {
        this.ensureOpen();
        const applied: AssetOperation[] = [];

        for (const operation of this.operations) {
            const result =
                operation.kind === 'add'
                    ? await this.assets.add(
                          operation.containerKey,
                          operation.assetKey,
                          operation.amount,
                      )
                    : await this.assets.remove(
                          operation.containerKey,
                          operation.assetKey,
                          operation.amount,
                      );
            if (isFailure(result)) {
                await this.rollback(applied);
                return result;
            }

            applied.push(operation);
        }

        this.committed = true;
        return succeed(undefined);
    }

    private async rollback(applied: readonly AssetOperation[]): Promise<void> {
        for (const operation of [...applied].reverse()) {
            if (operation.kind === 'add') {
                await this.assets.remove(
                    operation.containerKey,
                    operation.assetKey,
                    operation.amount,
                );
            } else {
                await this.assets.add(operation.containerKey, operation.assetKey, operation.amount);
            }
        }
    }

    private ensureOpen(): void {
        if (this.committed) {
            throw new DomainError('资产事务已经提交', 'asset-transaction-closed');
        }
    }
}
