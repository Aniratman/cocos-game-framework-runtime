import { DomainError, fail, succeed } from '@framework/kernel';
import type { OperationResult } from '@framework/kernel';
import type { NavigationPresenter, UiRoute } from '@framework/ui-flow';
import { instantiate, Node, Prefab } from 'cc';

import { CocosBundleLoader } from './CocosBundleLoader';

export type UiScreenInitializer = (
    route: UiRoute,
    node: Node,
    parameters: Readonly<Record<string, unknown>>,
) => void;

/**
 * 将 UiRoute 映射到 Bundle 内 Prefab。
 *
 * 调用示例：`new CocosUiPresenter(layer, bundleLoader)`。
 * 性能说明：页面节点按路由缓存并隐藏复用，避免主菜单和结算页反复实例化。
 */
export class CocosUiPresenter implements NavigationPresenter {
    private readonly screens = new Map<string, Node>();
    private screenInitializer: UiScreenInitializer | null = null;

    public constructor(
        private readonly layer: Node,
        private readonly bundles: CocosBundleLoader,
    ) {}

    public setScreenInitializer(initializer: UiScreenInitializer | null): void {
        this.screenInitializer = initializer;
    }

    public async showScreen(
        route: UiRoute,
        parameters: Readonly<Record<string, unknown>>,
    ): Promise<OperationResult<void>> {
        const cached = this.screens.get(route.key);
        if (cached !== undefined) {
            cached.active = true;
            this.screenInitializer?.(route, cached, parameters);
            return succeed(undefined);
        }

        const bundleResult = await this.bundles.load(route.bundle);
        if (!bundleResult.ok) {
            return bundleResult;
        }

        const prefabResult = await this.loadPrefab(bundleResult.value, route.prefab, route.bundle);
        if (!prefabResult.ok) {
            return prefabResult;
        }

        const node = instantiate(prefabResult.value);
        node.active = true;
        this.screenInitializer?.(route, node, parameters);
        this.layer.addChild(node);
        this.screens.set(route.key, node);
        return succeed(undefined);
    }

    public async hideScreen(route: UiRoute): Promise<void> {
        const node = this.screens.get(route.key);
        if (node !== undefined) {
            node.active = false;
        }
    }

    public dispose(): void {
        for (const node of this.screens.values()) {
            node.destroy();
        }
        this.screens.clear();
        this.screenInitializer = null;
    }

    private loadPrefab(
        bundle: import('cc').AssetManager.Bundle,
        path: string,
        bundleName: string,
    ): Promise<OperationResult<Prefab>> {
        return new Promise((resolve) => {
            bundle.load(path, Prefab, (error, prefab) => {
                if (error !== null && error !== undefined) {
                    resolve(
                        fail(
                            new DomainError(
                                `Prefab load failed: ${bundleName}/${path}; ${error.message}`,
                                'ui-prefab-load-error',
                            ),
                        ),
                    );
                    return;
                }

                resolve(succeed(prefab));
            });
        });
    }
}
