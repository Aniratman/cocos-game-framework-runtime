import { DomainError, fail, succeed } from '@framework/kernel';
import type { OperationResult } from '@framework/kernel';
import { AssetManager, assetManager } from 'cc';

export class CocosBundleLoader {
    private readonly references = new Map<string, number>();

    public async load(name: string): Promise<OperationResult<AssetManager.Bundle>> {
        const existing = assetManager.getBundle(name);
        if (existing !== null) {
            this.retain(name);
            return succeed(existing);
        }

        return new Promise((resolve) => {
            assetManager.loadBundle(name, (error, bundle) => {
                if (error !== null && error !== undefined) {
                    resolve(
                        fail(
                            new DomainError(
                                `Bundle load failed: ${name}; ${error.message}`,
                                'bundle-load-error',
                            ),
                        ),
                    );
                    return;
                }

                this.retain(name);
                resolve(succeed(bundle));
            });
        });
    }

    public release(name: string, force = false): void {
        const current = this.references.get(name) ?? 0;
        if (force || current <= 1) {
            this.references.delete(name);
            const bundle = assetManager.getBundle(name);
            if (bundle !== null) {
                bundle.releaseAll();
                assetManager.removeBundle(bundle);
            }
            return;
        }

        this.references.set(name, current - 1);
    }

    private retain(name: string): void {
        this.references.set(name, (this.references.get(name) ?? 0) + 1);
    }
}
