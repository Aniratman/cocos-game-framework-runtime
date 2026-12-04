import { DomainError, fail, succeed } from '@framework/kernel';
import type { OperationResult } from '@framework/kernel';
import { assetManager, path } from 'cc';
import type { AssetManager } from 'cc';

export interface CocosBundleLease {
    readonly bundle: AssetManager.Bundle;
    dispose(): void;
}

interface BundleOwnership {
    readonly bundle: AssetManager.Bundle;
    readonly managed: boolean;
    references: number;
}

type BundleLoadWaiter = (result: OperationResult<CocosBundleLease>) => void;

const ownerships = new WeakMap<AssetManager.Bundle, BundleOwnership>();
const pendingLoads = new Map<string, BundleLoadWaiter[]>();

export class CocosBundleLoader {
    private readonly references = new Map<string, CocosBundleLease[]>();

    public acquire(name: string): Promise<OperationResult<CocosBundleLease>> {
        const bundleName = path.basename(name);
        const pending = pendingLoads.get(bundleName);
        if (pending !== undefined) {
            return new Promise((resolve) => {
                pending.push(resolve);
            });
        }

        const existing = assetManager.getBundle(bundleName);
        if (existing !== null) {
            // Retain synchronously so another caller can release its lease immediately.
            return Promise.resolve(succeed(retainBundle(getOwnership(existing, false))));
        }

        return loadSharedBundle(name, bundleName);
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
    name: string,
    bundleName: string,
): Promise<OperationResult<CocosBundleLease>> {
    return new Promise((resolve) => {
        const waiters = [resolve];
        pendingLoads.set(bundleName, waiters);
        const finish = (error: unknown, bundle?: AssetManager.Bundle): void => {
            if (pendingLoads.get(bundleName) !== waiters) {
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
            const ownership = getOwnership(bundle, true);
            for (const waiter of waiters) {
                waiter(succeed(retainBundle(ownership)));
            }
        };

        try {
            assetManager.loadBundle(name, finish);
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

function getOwnership(bundle: AssetManager.Bundle, managed: boolean): BundleOwnership {
    const existing = ownerships.get(bundle);
    if (existing !== undefined) {
        return existing;
    }

    const ownership = { bundle, managed, references: 0 };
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
