import { DomainError } from '../../kernel/contracts/DomainError';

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
}
