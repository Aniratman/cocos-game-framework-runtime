import type { AssetCode } from './AssetCode';
import type { AssetDefinition, AssetDefinitionRegistry } from './AssetDefinitionRegistry';
import type { AssetInstance, AssetInstanceId } from './AssetInstance';
import type { AssetInstanceRepository } from './AssetInstanceRepository';

export class AssetQueryService {
    public constructor(
        private readonly definitions: AssetDefinitionRegistry,
        private readonly instances: AssetInstanceRepository,
    ) {}

    public getDefinition(code: AssetCode): AssetDefinition | undefined {
        return this.definitions.getByCode(code);
    }

    public getInstance(instanceId: AssetInstanceId): AssetInstance | undefined {
        return this.instances.get(instanceId);
    }

    public getOwnedInstances(code: AssetCode): readonly AssetInstance[] {
        return this.instances.getByAssetCode(code);
    }
}
