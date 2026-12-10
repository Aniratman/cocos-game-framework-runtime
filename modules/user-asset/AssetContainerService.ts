import { DomainError } from '../../kernel/contracts/DomainError';
import { fail, succeed } from '../../kernel/contracts/OperationResult';
import type { OperationResult } from '../../kernel/contracts/OperationResult';

import type { AssetCode } from './AssetCode';
import { AssetContainer } from './AssetContainer';
import type { AssetDefinition, AssetDefinitionRegistry } from './AssetDefinitionRegistry';
import type { AssetInstanceRepository } from './AssetInstanceRepository';
import type { AssetContainerPolicy, AssetPolicyRegistry } from './AssetPolicyRegistry';

export class AssetContainerService {
    private readonly containers = new Map<string, AssetContainer>();
    private readonly splitBalances = new Map<string, Map<AssetCode, number>>();

    public constructor(
        private readonly definitions: AssetDefinitionRegistry,
        private readonly instances: AssetInstanceRepository,
        private readonly policies: AssetPolicyRegistry,
    ) {}

    public async add(
        containerKey: string,
        assetKey: string,
        amount: number,
    ): Promise<OperationResult<void>> {
        if (!Number.isInteger(amount) || amount <= 0) {
            return fail(new DomainError('资产数量必须为正整数', 'invalid-asset-amount'));
        }

        let policy: AssetContainerPolicy;
        try {
            policy = this.policies.get(containerKey);
        } catch (error: unknown) {
            if (error instanceof DomainError) {
                return fail(error);
            }
            throw error;
        }
        const definition = this.definitions.getByKey(assetKey);
        if (definition === undefined) {
            return fail(new DomainError(`资产定义不存在：${assetKey}`, 'missing-asset-definition'));
        }

        if (!definition.stackable || !policy.allowStackable) {
            return fail(new DomainError('当前资产或容器不支持堆叠', 'asset-not-stackable'));
        }

        const container = this.ensureContainer(containerKey);
        const current = container.get(definition.code);
        const isNewKind = current === 0;
        if (isNewKind && container.kindCount >= policy.capacity) {
            return fail(new DomainError('资产容器已满', 'asset-container-full'));
        }

        container.set(definition.code, current + amount);
        return succeed(undefined);
    }

    public async split(
        containerKey: string,
        assetKey: string,
        amount: number,
    ): Promise<OperationResult<void>> {
        const definition = this.requireDefinition(assetKey);
        const container = this.ensureContainer(containerKey);
        const current = container.get(definition.code);
        if (amount <= 0 || amount > current) {
            return fail(new DomainError('拆分数量超出持有数量', 'invalid-asset-split'));
        }

        container.set(definition.code, current - amount);
        const split = this.splitBalances.get(containerKey) ?? new Map<AssetCode, number>();
        split.set(definition.code, (split.get(definition.code) ?? 0) + amount);
        this.splitBalances.set(containerKey, split);
        return succeed(undefined);
    }

    public async remove(
        containerKey: string,
        assetKey: string,
        amount: number,
    ): Promise<OperationResult<void>> {
        const definition = this.requireDefinition(assetKey);
        const container = this.ensureContainer(containerKey);
        const current = container.get(definition.code);
        if (!Number.isInteger(amount) || amount <= 0 || amount > current) {
            return fail(new DomainError('资产数量不足', 'insufficient-assets'));
        }

        container.set(definition.code, current - amount);
        return succeed(undefined);
    }

    public async merge(containerKey: string, assetKey: string): Promise<OperationResult<void>> {
        const definition = this.requireDefinition(assetKey);
        const split = this.splitBalances.get(containerKey);
        const amount = split?.get(definition.code) ?? 0;
        if (amount <= 0) {
            return fail(new DomainError('没有可合并的拆分资产', 'missing-split-assets'));
        }

        const container = this.ensureContainer(containerKey);
        container.set(definition.code, container.get(definition.code) + amount);
        split?.delete(definition.code);
        return succeed(undefined);
    }

    public count(containerKey: string, assetKey: string): number {
        const definition = this.requireDefinition(assetKey);
        return this.containers.get(containerKey)?.get(definition.code) ?? 0;
    }

    public exportSnapshot(): UserAssetSnapshot {
        return {
            containers: Array.from(this.containers.values()).map((container) => ({
                key: container.key,
                balances: container.entries().map(([code, amount]) => ({
                    code,
                    amount,
                })),
            })),
            instances: this.instances.entries().map((instance) => ({
                instanceId: instance.instanceId,
                code: instance.assetCode,
                state: instance.state,
            })),
        };
    }

    public restoreSnapshot(snapshot: UserAssetSnapshot): OperationResult<void> {
        const containers = new Map<string, AssetContainer>();
        for (const entry of snapshot.containers) {
            let policy: AssetContainerPolicy;
            try {
                policy = this.policies.get(entry.key);
            } catch (error: unknown) {
                if (error instanceof DomainError) {
                    return fail(error);
                }
                throw error;
            }

            const container = new AssetContainer(entry.key);
            for (const balance of entry.balances) {
                const definition = this.definitions.getByCode(balance.code);
                if (
                    definition === undefined ||
                    !Number.isInteger(balance.amount) ||
                    balance.amount <= 0
                ) {
                    return fail(
                        new DomainError('Invalid asset container balance', 'invalid-asset-save'),
                    );
                }
                container.set(balance.code, balance.amount);
            }
            if (container.kindCount > policy.capacity) {
                return fail(
                    new DomainError('Asset container capacity exceeded', 'asset-container-full'),
                );
            }
            containers.set(entry.key, container);
        }

        for (const instance of snapshot.instances) {
            if (this.definitions.getByCode(instance.code) === undefined) {
                return fail(new DomainError('Unknown asset instance code', 'invalid-asset-save'));
            }
        }
        const restoredInstances = this.instances.restore(
            snapshot.instances.map((instance) => ({
                instanceId: instance.instanceId,
                assetCode: instance.code,
                state: instance.state,
            })),
        );
        if (!restoredInstances.ok) {
            return restoredInstances;
        }

        this.containers.clear();
        this.splitBalances.clear();
        for (const [key, container] of containers) {
            this.containers.set(key, container);
        }
        return succeed(undefined);
    }

    public getInstanceRepository(): AssetInstanceRepository {
        return this.instances;
    }

    private ensureContainer(key: string): AssetContainer {
        this.policies.get(key);
        const existing = this.containers.get(key);
        if (existing !== undefined) {
            return existing;
        }

        const container = new AssetContainer(key);
        this.containers.set(key, container);
        return container;
    }

    private requireDefinition(key: string): AssetDefinition {
        const definition = this.definitions.getByKey(key);
        if (definition === undefined) {
            throw new DomainError(`资产定义不存在：${key}`, 'missing-asset-definition');
        }

        return definition;
    }
}

export interface UserAssetSnapshot {
    readonly containers: readonly {
        readonly key: string;
        readonly balances: readonly {
            readonly code: AssetCode;
            readonly amount: number;
        }[];
    }[];
    readonly instances: readonly {
        readonly instanceId: number;
        readonly code: AssetCode;
        readonly state: Readonly<Record<string, unknown>>;
    }[];
}
