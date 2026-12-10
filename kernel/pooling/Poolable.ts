export interface Poolable {
    onSpawn(): void;
    onDespawn(): void;
    dispose(): void;
}
