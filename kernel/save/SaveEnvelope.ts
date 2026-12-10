export interface SaveEnvelope {
    readonly formatVersion: number;
    readonly contentVersion: number;
    readonly checksum: string;
    readonly payload: string;
}
