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

        const availableIdleSlots = this.maxIdle - this.inactive.length;
        const availableCapacity = this.maxSize - this.createdCount;
        const additions = Math.min(count, availableIdleSlots, availableCapacity);
        for (let index = 0; index < additions; index += 1) {
            this.inactive.push(this.create());
        }
    }

    public acquire(): T {
        const existing = this.inactive.pop();
        const object = existing ?? this.create();

        try {
            object.onSpawn();
        } catch (error: unknown) {
            this.discardAfterFailure(object, error);
        }

        if (existing !== undefined) {
            this.reusedCount += 1;
        }

        this.active.add(object);
        return object;
    }

    public release(object: T): void {
        if (!this.active.delete(object)) {
            throw new DomainError('对象不在该池的活跃集合中', 'invalid-pool-release');
        }

        try {
            object.onDespawn();
        } catch (error: unknown) {
            this.discardAfterFailure(object, error);
        }

        if (this.inactive.length < this.maxIdle) {
            this.inactive.push(object);
        } else {
            this.discard(object);
        }
    }

    public clear(): void {
        const failures: unknown[] = [];
        for (const object of this.inactive.splice(0)) {
            try {
                this.discard(object);
            } catch (error: unknown) {
                failures.push(error);
            }
        }

        if (failures.length === 1) {
            throw failures[0];
        }
        if (failures.length > 1) {
            throw new AggregateError(failures, '清空对象池时销毁对象失败');
        }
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

    private discard(object: T): void {
        this.createdCount -= 1;
        object.dispose();
    }

    private discardAfterFailure(object: T, error: unknown): never {
        try {
            this.discard(object);
        } catch (disposeError: unknown) {
            throw new AggregateError([error, disposeError], '对象池生命周期回调与销毁均失败');
        }
        throw error;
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
