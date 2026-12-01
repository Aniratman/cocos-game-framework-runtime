import type { AssetContainerService } from './AssetContainerService';
import type { UserAssetPersistence } from './UserAssetModule';
import { UserAssetModule } from './UserAssetModule';

export function installUserAsset(
    containers: AssetContainerService,
    persistence?: UserAssetPersistence,
): UserAssetModule {
    return new UserAssetModule(containers, persistence);
}

export { AssetCodeCodec } from './AssetCodeCodec';
export { AssetCodeLayout } from './AssetCodeLayout';
export { AssetContainer } from './AssetContainer';
export { AssetContainerService } from './AssetContainerService';
export { AssetDefinitionRegistry } from './AssetDefinitionRegistry';
export { AssetInstanceRepository } from './AssetInstanceRepository';
export { AssetPolicyRegistry } from './AssetPolicyRegistry';
export { AssetQueryService } from './AssetQueryService';
export { AssetSaveCodec } from './AssetSaveCodec';
export { AssetTransaction } from './AssetTransaction';
export { UserAssetModule } from './UserAssetModule';
export type { UserAssetPersistence } from './UserAssetModule';
export type { AssetCode, AssetCodeParts } from './AssetCode';
export type { AssetCodeLayoutDefinition } from './AssetCodeLayout';
export type { AssetDefinition } from './AssetDefinitionRegistry';
export type { AssetInstance, AssetInstanceId } from './AssetInstance';
export type { AssetKey } from './AssetKey';
export type { AssetContainerPolicy } from './AssetPolicyRegistry';
export type { UserAssetSnapshot } from './AssetContainerService';
export type { AssetOperation, AssetOperationKind } from './AssetTransaction';
