import type { AssetCode } from './AssetCode';

export class AssetContainer {
    private readonly balances = new Map<AssetCode, number>();

    public constructor(public readonly key: string) {}

    public get(code: AssetCode): number {
        return this.balances.get(code) ?? 0;
    }

    public set(code: AssetCode, amount: number): void {
        if (amount <= 0) {
            this.balances.delete(code);
        } else {
            this.balances.set(code, amount);
        }
    }

    public get kindCount(): number {
        return this.balances.size;
    }

    public entries(): readonly (readonly [AssetCode, number])[] {
        return Array.from(this.balances.entries());
    }

    public clear(): void {
        this.balances.clear();
    }
}
