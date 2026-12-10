import { DomainError, fail, succeed } from '@framework/kernel';
import type { OperationResult } from '@framework/kernel';
import type { Asset } from 'cc';

import type { CocosBundleLease, CocosBundleLoader } from './CocosBundleLoader';

export type AssetConstructor<T extends Asset> = new () => T;

export interface AssetHandle<T extends Asset> {
    readonly asset: T;
    dispose(): void;
}

interface AssetEntry {
    readonly asset: Asset;
    readonly lease: CocosBundleLease;
    references: number;
    disposed: boolean;
}

type AssetGroups<TValue> = Map<string, Map<AssetConstructor<Asset>, Map<string, TValue>>>;

function readGroup<TValue>(
    groups: AssetGroups<TValue>,
    bundleName: string,
    type: AssetConstructor<Asset>,
    assetPath: string,
): TValue | undefined {
    return groups.get(bundleName)?.get(type)?.get(assetPath);
}

function writeGroup<TValue>(
    groups: AssetGroups<TValue>,
    bundleName: string,
    type: AssetConstructor<Asset>,
    assetPath: string,
    value: TValue,
): void {
    const types = groups.get(bundleName) ?? new Map<AssetConstructor<Asset>, Map<string, TValue>>();
    groups.set(bundleName, types);
    const paths = types.get(type) ?? new Map<string, TValue>();
    types.set(type, paths);
    paths.set(assetPath, value);
}

function deleteGroup<TValue>(
    groups: AssetGroups<TValue>,
    bundleName: string,
    type: AssetConstructor<Asset>,
    assetPath: string,
): void {
    const types = groups.get(bundleName);
    const paths = types?.get(type);
    paths?.delete(assetPath);
    if (paths !== undefined && paths.size === 0) {
        types?.delete(type);
    }
    if (types !== undefined && types.size === 0) {
        groups.delete(bundleName);
    }
}

function describeError(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

/**
 * 资源作用域：把 Bundle 租约与 Asset 引用绑定为可释放句柄。
 *
 * 调用示例：`const loaded = await assetScope.acquire('ui', 'screens/Main', Prefab);`
 * 注意事项：同名同类型资源共享一次加载；最后一个句柄释放时 decRef 并归还租约。
 */
export class CocosAssetScope {
    private readonly entries: AssetGroups<AssetEntry> = new Map();
    private readonly pending: AssetGroups<Promise<OperationResult<AssetEntry>>> = new Map();
    private disposed = false;

    public constructor(private readonly bundleLoader: CocosBundleLoader) {}

    public async acquire<T extends Asset>(
        bundleName: string,
        assetPath: string,
        type: AssetConstructor<T>,
    ): Promise<OperationResult<AssetHandle<T>>> {
        if (this.disposed) {
            return this.disposedFailure();
        }

        const existing = readGroup(this.entries, bundleName, type, assetPath);
        if (existing !== undefined) {
            return this.acquireHandle(bundleName, assetPath, type, existing);
        }

        const pending = readGroup(this.pending, bundleName, type, assetPath);
        const loading = pending ?? this.beginLoad(bundleName, assetPath, type);
        let result: OperationResult<AssetEntry>;
        try {
            result = await loading;
        } catch (error: unknown) {
            return fail(
                new DomainError(
                    `Asset load rejected: ${bundleName}/${assetPath}; ${describeError(error)}`,
                    'bundle-asset-load-error',
                ),
            );
        }
        if (!result.ok) {
            return result;
        }
        return this.commitHandle(bundleName, assetPath, type, result.value);
    }

    public dispose(): void {
        if (this.disposed) {
            return;
        }
        this.disposed = true;
        this.pending.clear();

        const entries: AssetEntry[] = [];
        // Iterate directly because Creator can lower a spread argument to an array-like apply.
        for (const types of this.entries.values()) {
            for (const paths of types.values()) {
                for (const entry of paths.values()) {
                    entries.push(entry);
                }
            }
        }
        this.entries.clear();
        for (const entry of entries) {
            this.disposeEntry(entry);
        }
    }

    private beginLoad<T extends Asset>(
        bundleName: string,
        assetPath: string,
        type: AssetConstructor<T>,
    ): Promise<OperationResult<AssetEntry>> {
        const loading = this.createEntry(bundleName, assetPath, type);
        const tracked = loading.finally(() => {
            deleteGroup(this.pending, bundleName, type, assetPath);
        });
        writeGroup(this.pending, bundleName, type, assetPath, tracked);
        return tracked;
    }

    private async createEntry<T extends Asset>(
        bundleName: string,
        assetPath: string,
        type: AssetConstructor<T>,
    ): Promise<OperationResult<AssetEntry>> {
        let acquired: OperationResult<CocosBundleLease>;
        try {
            acquired = await this.bundleLoader.acquire(bundleName);
        } catch (error: unknown) {
            return fail(
                new DomainError(
                    `Bundle acquire rejected: ${bundleName}; ${describeError(error)}`,
                    'bundle-load-error',
                ),
            );
        }
        if (!acquired.ok) {
            return acquired;
        }

        const lease = acquired.value;
        let committed = false;
        try {
            if (this.disposed) {
                return this.disposedFailure();
            }

            let loaded: OperationResult<T>;
            try {
                loaded = await this.bundleLoader.loadAsset(lease.bundle, assetPath, type);
            } catch (error: unknown) {
                return fail(
                    new DomainError(
                        `Asset load rejected: ${bundleName}/${assetPath}; ${describeError(error)}`,
                        'bundle-asset-load-error',
                    ),
                );
            }
            if (!loaded.ok) {
                return loaded;
            }
            if (this.disposed) {
                return this.disposedFailure();
            }

            try {
                loaded.value.addRef();
            } catch (error: unknown) {
                return fail(
                    new DomainError(
                        `Asset retain failed: ${bundleName}/${assetPath}; ${describeError(error)}`,
                        'asset-retain-error',
                    ),
                );
            }

            committed = true;
            return succeed({
                asset: loaded.value,
                lease,
                references: 0,
                disposed: false,
            });
        } finally {
            if (!committed) {
                lease.dispose();
            }
        }
    }

    /**
     * Publishes the entry only when the first waiter claims it, so a pending entry never has
     * zero references while other same-key waiters are still queued behind the shared load.
     */
    private commitHandle<T extends Asset>(
        bundleName: string,
        assetPath: string,
        type: AssetConstructor<T>,
        created: AssetEntry,
    ): OperationResult<AssetHandle<T>> {
        if (this.disposed) {
            this.disposeEntry(created);
            return this.disposedFailure();
        }

        const current = readGroup(this.entries, bundleName, type, assetPath);
        if (current !== undefined && current !== created) {
            this.disposeEntry(created);
            return this.acquireHandle(bundleName, assetPath, type, current);
        }
        if (current === created) {
            current.references += 1;
            return succeed(this.makeHandle(bundleName, assetPath, type, current));
        }
        if (created.disposed) {
            return this.disposedFailure();
        }

        created.references = 1;
        writeGroup(this.entries, bundleName, type, assetPath, created);
        return succeed(this.makeHandle(bundleName, assetPath, type, created));
    }

    private acquireHandle<T extends Asset>(
        bundleName: string,
        assetPath: string,
        type: AssetConstructor<T>,
        entry: AssetEntry,
    ): OperationResult<AssetHandle<T>> {
        if (entry.disposed) {
            return this.disposedFailure();
        }
        entry.references += 1;
        return succeed(this.makeHandle(bundleName, assetPath, type, entry));
    }

    private makeHandle<T extends Asset>(
        bundleName: string,
        assetPath: string,
        type: AssetConstructor<T>,
        entry: AssetEntry,
    ): AssetHandle<T> {
        let released = false;
        return {
            asset: entry.asset as T,
            dispose: () => {
                if (released) {
                    return;
                }
                released = true;
                this.releaseEntry(bundleName, assetPath, type, entry);
            },
        };
    }

    private releaseEntry(
        bundleName: string,
        assetPath: string,
        type: AssetConstructor<Asset>,
        entry: AssetEntry,
    ): void {
        if (entry.disposed) {
            return;
        }
        entry.references -= 1;
        if (entry.references > 0) {
            return;
        }
        deleteGroup(this.entries, bundleName, type, assetPath);
        this.disposeEntry(entry);
    }

    private disposeEntry(entry: AssetEntry): void {
        if (entry.disposed) {
            return;
        }
        entry.disposed = true;
        entry.asset.decRef();
        entry.lease.dispose();
    }

    private disposedFailure(): OperationResult<never> {
        return fail(new DomainError('Asset scope has been disposed', 'asset-scope-disposed'));
    }
}
