export type AssetCode = number;

export interface AssetCodeParts {
    readonly layoutVersion: number;
    readonly domain: number;
    readonly kind: number;
    readonly serial: number;
}
