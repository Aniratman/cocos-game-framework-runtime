export interface PoolStats {
    readonly active: number;
    readonly inactive: number;
    readonly created: number;
    readonly reused: number;
    readonly capacity: number;
}
