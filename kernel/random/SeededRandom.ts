const UINT32_RANGE = 4_294_967_296;
const FALLBACK_SEED = 0x6d2b79f5;

export class SeededRandom {
    private state: number;

    public constructor(seed: number) {
        const normalized = seed >>> 0;
        this.state = normalized === 0 ? FALLBACK_SEED : normalized;
    }

    public next(): number {
        let value = this.state;
        value ^= value << 13;
        value ^= value >>> 17;
        value ^= value << 5;
        this.state = value >>> 0;

        return (this.state + 0.5) / UINT32_RANGE;
    }

    public nextInt(minInclusive: number, maxInclusive: number): number {
        if (!Number.isInteger(minInclusive) || !Number.isInteger(maxInclusive)) {
            throw new Error('随机整数边界必须为整数');
        }

        if (maxInclusive < minInclusive) {
            throw new Error('随机整数上界不能小于下界');
        }

        const range = maxInclusive - minInclusive + 1;
        return minInclusive + Math.floor(this.next() * range);
    }
}
