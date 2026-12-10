import type { AssetCode } from './AssetCode';

export type AssetInstanceId = number;

export interface AssetInstance {
    readonly instanceId: AssetInstanceId;
    readonly assetCode: AssetCode;
    readonly state: Readonly<Record<string, unknown>>;
}
