import { DomainError } from '../../kernel/contracts/DomainError';
import { fail, succeed } from '../../kernel/contracts/OperationResult';
import type { OperationResult } from '../../kernel/contracts/OperationResult';

import type { AssetCode } from './AssetCode';
import type { AssetInstance, AssetInstanceId } from './AssetInstance';

export class AssetInstanceRepository {
    private readonly instances = new Map<AssetInstanceId, AssetInstance>();
    private nextId = 1;

    public create(
        assetCode: AssetCode,
        state: Readonly<Record<string, unknown>> = {},
    ): AssetInstance {
        const instance: AssetInstance = {
            instanceId: this.nextId,
            assetCode,
            state: Object.freeze({ ...state }),
        };
        this.nextId += 1;
        this.instances.set(instance.instanceId, instance);
        return instance;
    }

    public get(instanceId: AssetInstanceId): AssetInstance | undefined {
        return this.instances.get(instanceId);
    }

    public add(instance: AssetInstance): void {
        if (this.instances.has(instance.instanceId)) {
            throw new DomainError('资产实例 ID 重复', 'duplicate-asset-instance');
        }

        this.instances.set(instance.instanceId, instance);
        this.nextId = Math.max(this.nextId, instance.instanceId + 1);
    }

    public remove(instanceId: AssetInstanceId): AssetInstance | undefined {
        const instance = this.instances.get(instanceId);
        this.instances.delete(instanceId);
        return instance;
    }

    public getByAssetCode(assetCode: AssetCode): readonly AssetInstance[] {
        return Array.from(this.instances.values()).filter(
            (instance) => instance.assetCode === assetCode,
        );
    }

    public entries(): readonly AssetInstance[] {
        return Array.from(this.instances.values());
    }

    public restore(instances: readonly AssetInstance[]): OperationResult<void> {
        const restored = new Map<AssetInstanceId, AssetInstance>();
        for (const instance of instances) {
            if (
                !Number.isInteger(instance.instanceId) ||
                instance.instanceId < 1 ||
                restored.has(instance.instanceId)
            ) {
                return fail(new DomainError('Invalid asset instance id', 'invalid-asset-instance'));
            }
            if (instance.state === null || typeof instance.state !== 'object') {
                return fail(
                    new DomainError('Invalid asset instance state', 'invalid-asset-instance-state'),
                );
            }
            restored.set(instance.instanceId, instance);
        }

        this.instances.clear();
        this.nextId = 1;
        for (const instance of restored.values()) {
            this.add(instance);
        }
        return succeed(undefined);
    }
}
