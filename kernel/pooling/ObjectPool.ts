import { DomainError } from '../contracts/DomainError';

import type { Poolable } from './Poolable';
import type { PoolStats } from './PoolStats';

export interface ObjectPoolOptions<T extends Poolable> {
    readonly create: () => T;
    readonly maxSize: number;
    readonly maxIdle?: number;
}

export class ObjectPool<T extends Poolable> {
    private readonly active = new Set<T>();
    private readonly inactive: T[] = [];
    private readonly createObject: () => T;
    private readonly maxSize: number;
    private readonly maxIdle: number;
    private createdCount = 0;
    private reusedCount = 0;

    public constructor(options: ObjectPoolOptions<T>) {
        if (!Number.isInteger(options.maxSize) || options.maxSize < 1) {
            throw new DomainError('对象池容量必须为正整数', 'invalid-pool-size');
        }

        const maxIdle = options.maxIdle ?? options.maxSize;
        if (!Number.isInteger(maxIdle) || maxIdle < 0 || maxIdle > options.maxSize) {
            throw new DomainError('空闲容量必须介于 0 和池容量之间', 'invalid-pool-idle-size');
        }

        this.createObject = options.create;
        this.maxSize = options.maxSize;
        this.maxIdle = maxIdle;
    }

    public prewarm(count: number): void {
        if (!Number.isInteger(count) || count < 0) {
            throw new DomainError('预热数量必须为非负整数', 'invalid-prewarm-count');
        }

        const target = Math.min(this.createdCount + count, this.maxSize);
        while (this.createdCount < target) {
            this.inactive.push(this.create());
        }
    }

    public acquire(): T {
        const existing = this.inactive.pop();
        const object = existing ?? this.create();

        if (object === undefined) {
            throw new DomainError('对象池已耗尽', 'pool-exhausted');
        }

        if (existing !== undefined) {
            this.reusedCount += 1;
        }

        this.active.add(object);
        object.onSpawn();
        return object;
    }

    public release(object: T): void {
        if (!this.active.delete(object)) {
            throw new DomainError('对象不在该池的活跃集合中', 'invalid-pool-release');
        }

        object.onDespawn();

        if (this.inactive.length < this.maxIdle) {
            this.inactive.push(object);
        } else {
            object.dispose();
            this.createdCount -= 1;
        }
    }

    public clear(): void {
        for (const object of this.inactive) {
            object.dispose();
            this.createdCount -= 1;
        }

        this.inactive.length = 0;
    }

    public getStats(): PoolStats {
        return {
            active: this.active.size,
            inactive: this.inactive.length,
            created: this.createdCount,
            reused: this.reusedCount,
            capacity: this.maxSize,
        };
    }

    private create(): T {
        if (this.createdCount >= this.maxSize) {
            throw new DomainError('对象池已达到容量上限', 'pool-exhausted');
        }

        const object = this.createObject();
        this.createdCount += 1;
        return object;
    }
}
