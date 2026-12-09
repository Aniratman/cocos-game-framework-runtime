import { DomainError, fail, succeed } from '@framework/kernel';
import type { OperationResult } from '@framework/kernel';
import { assetManager, path } from 'cc';
import type { Asset, AssetManager } from 'cc';

export interface CocosBundleLease {
    readonly bundle: AssetManager.Bundle;
    dispose(): void;
}

interface BundleOwnership {
    readonly bundle: AssetManager.Bundle;
    readonly managed: boolean;
    readonly source: BundleSource;
    references: number;
}

type BundleLoadWaiter = (result: OperationResult<CocosBundleLease>) => void;
interface BundleSource {
    readonly name: string;
    readonly version: string | undefined;
}
interface PendingBundle {
    readonly source: BundleSource;
    readonly waiters: BundleLoadWaiter[];
}

const ownerships = new WeakMap<AssetManager.Bundle, BundleOwnership>();
const pendingLoads = new Map<string, PendingBundle>();
type AssetType<T extends Asset> = new () => T;
type PendingAssetPaths = Map<string, Promise<OperationResult<Asset>>>;
const pendingAssets = new WeakMap<AssetManager.Bundle, Map<AssetType<Asset>, PendingAssetPaths>>();

function matchesSource(left: BundleSource, right: BundleSource): boolean {
    return left.name === right.name && left.version === right.version;
}

function sourceConflict(source: BundleSource): Promise<OperationResult<never>> {
    return Promise.resolve(
        fail(
            new DomainError(
                `A different source owns bundle ${path.basename(source.name)}`,
                'bundle-source-conflict',
            ),
        ),
    );
}

export class CocosBundleLoader {
    private readonly references = new Map<string, CocosBundleLease[]>();

    /** The caller must hold a bundle lease until the asset is no longer in use. */
    public loadAsset<T extends Asset>(
        bundle: AssetManager.Bundle,
        assetPath: string,
        type: AssetType<T>,
    ): Promise<OperationResult<T>> {
        const types = pendingAssets.get(bundle) ?? new Map<AssetType<Asset>, PendingAssetPaths>();
        pendingAssets.set(bundle, types);
        const paths = types.get(type) ?? new Map<string, Promise<OperationResult<Asset>>>();
        types.set(type, paths);
        const pending = paths.get(assetPath);
        if (pending !== undefined) {
            // The engine constructor is part of the request key.
            return pending as Promise<OperationResult<T>>;
        }

        const loading = new Promise<T>((resolve, reject) => {
            bundle.load(assetPath, type, (error, asset) => {
                if (error) {
                    reject(error);
                } else {
                    resolve(asset);
                }
            });
        })
            .then(succeed)
            .catch((error: unknown) => {
                const reason = error instanceof Error ? error.message : String(error);
                return fail(
                    new DomainError(
                        `Asset load failed: ${bundle.name}/${assetPath}; ${reason}`,
                        'bundle-asset-load-error',
                    ),
                );
            })
            .finally(() => {
                paths.delete(assetPath);
                if (paths.size === 0) {
                    types.delete(type);
                }
            });
        paths.set(assetPath, loading);
        return loading;
    }

    public acquire(name: string, version?: string): Promise<OperationResult<CocosBundleLease>> {
        const source = { name, version };
        const bundleName = path.basename(name);
        const pending = pendingLoads.get(bundleName);
        if (pending !== undefined) {
            if (!matchesSource(pending.source, source)) {
                return sourceConflict(source);
            }
            return new Promise((resolve) => {
                pending.waiters.push(resolve);
            });
        }

        const existing = assetManager.getBundle(bundleName);
        if (existing !== null) {
            const ownership = ownerships.get(existing);
            if (ownership !== undefined && !matchesSource(ownership.source, source)) {
                return sourceConflict(source);
            }
            if (ownership === undefined && (name !== bundleName || version !== undefined)) {
                return sourceConflict(source);
            }
            // Retain synchronously so another caller can release its lease immediately.
            return Promise.resolve(
                succeed(retainBundle(ownership ?? getOwnership(existing, false, source))),
            );
        }

        return loadSharedBundle(source, bundleName);
    }

    public async load(name: string): Promise<OperationResult<AssetManager.Bundle>> {
        const acquired = await this.acquire(name);
        if (!acquired.ok) {
            return acquired;
        }

        const leases = this.references.get(name) ?? [];
        leases.push(acquired.value);
        this.references.set(name, leases);
        return succeed(acquired.value.bundle);
    }

    public release(name: string, force = false): void {
        const leases = this.references.get(name);
        if (leases === undefined) {
            return;
        }

        const released = leases.splice(force ? 0 : -1);
        if (leases.length === 0) {
            this.references.delete(name);
        }
        for (const lease of released) {
            lease.dispose();
        }
    }
}

function loadSharedBundle(
    source: BundleSource,
    bundleName: string,
): Promise<OperationResult<CocosBundleLease>> {
    const { name, version } = source;
    return new Promise((resolve) => {
        const waiters = [resolve];
        const pending = { waiters, source };
        pendingLoads.set(bundleName, pending);
        const finish = (error: unknown, bundle?: AssetManager.Bundle): void => {
            if (pendingLoads.get(bundleName) !== pending) {
                return;
            }
            pendingLoads.delete(bundleName);

            if (error || bundle === undefined) {
                const message = error instanceof Error ? error.message : String(error);
                const result = fail(
                    new DomainError(`Bundle load failed: ${name}; ${message}`, 'bundle-load-error'),
                );
                for (const waiter of waiters) {
                    waiter(result);
                }
                return;
            }

            // Retain every pending lease before any caller can release one.
            const ownership = getOwnership(bundle, true, source);
            for (const waiter of waiters) {
                waiter(succeed(retainBundle(ownership)));
            }
        };

        try {
            if (version === undefined) {
                assetManager.loadBundle(name, finish);
            } else {
                assetManager.loadBundle(name, { version }, finish);
            }
        } catch (error: unknown) {
            finish(error);
        }
    });
}

function retainBundle(ownership: BundleOwnership): CocosBundleLease {
    ownership.references += 1;
    let disposed = false;
    return {
        bundle: ownership.bundle,
        dispose: () => {
            if (disposed) {
                return;
            }
            disposed = true;
            releaseBundle(ownership);
        },
    };
}

function getOwnership(
    bundle: AssetManager.Bundle,
    managed: boolean,
    source: BundleSource,
): BundleOwnership {
    const existing = ownerships.get(bundle);
    if (existing !== undefined) {
        return existing;
    }

    const ownership = { bundle, managed, source, references: 0 };
    ownerships.set(bundle, ownership);
    return ownership;
}

function releaseBundle(ownership: BundleOwnership): void {
    ownership.references -= 1;
    if (ownership.references > 0) {
        return;
    }

    const { bundle, managed } = ownership;
    ownerships.delete(bundle);
    if (managed && assetManager.getBundle(bundle.name) === bundle) {
        bundle.releaseAll();
        assetManager.removeBundle(bundle);
    }
}
