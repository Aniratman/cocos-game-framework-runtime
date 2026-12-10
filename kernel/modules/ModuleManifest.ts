export interface ModuleManifest {
    readonly id: string;
    readonly version: string;
    readonly dependencies: readonly string[];
}
