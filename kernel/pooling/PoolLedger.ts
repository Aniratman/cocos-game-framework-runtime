import { DomainError } from '../contracts/DomainError';

import type { PoolStats } from './PoolStats';

export class PoolLedger<T> {
    private readonly active = new Set<T>();
    private readonly capacity: number;
    private createdCount = 0;
    private reusedCount = 0;

    public constructor(capacity: number) {
        if (!Number.isInteger(capacity) || capacity < 1) {
            throw new DomainError(
                'Pool capacity must be a positive integer',
                'invalid-pool-capacity',
            );
        }
        this.capacity = capacity;
    }

    public get created(): number {
        return this.createdCount;
    }

    public get canCreate(): boolean {
        return this.createdCount < this.capacity;
    }

    public recordCreated(item: T): void {
        this.ensureCanCreate();
        this.ensureInactive(item);
        this.createdCount += 1;
        this.active.add(item);
    }

    public recordReused(item: T): void {
        this.ensureInactive(item);
        this.reusedCount += 1;
        this.active.add(item);
    }

    public recordPrewarm(): void {
        this.ensureCanCreate();
        this.createdCount += 1;
    }

    public release(item: T): void {
        if (!this.active.delete(item)) {
            throw new DomainError('Pool entry is not active', 'invalid-pool-release');
        }
    }

    public clear(): void {
        this.active.clear();
        this.createdCount = 0;
        this.reusedCount = 0;
    }

    public getStats(inactive: number): PoolStats {
        return {
            active: this.active.size,
            inactive,
            created: this.createdCount,
            reused: this.reusedCount,
            capacity: this.capacity,
        };
    }

    private ensureCanCreate(): void {
        if (this.createdCount >= this.capacity) {
            throw new DomainError('Pool capacity exhausted', 'pool-exhausted');
        }
    }

    private ensureInactive(item: T): void {
        if (this.active.has(item)) {
            throw new DomainError('Pool entry is already active', 'duplicate-pool-acquire');
        }
    }
}
