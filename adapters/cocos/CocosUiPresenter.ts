import { DomainError, fail, succeed } from '@framework/kernel';
import type { OperationResult } from '@framework/kernel';
import type { NavigationPresenter, UiRoute } from '@framework/ui-flow';
import { instantiate, Prefab } from 'cc';
import type { AssetManager, Node } from 'cc';

import type { CocosBundleLease, CocosBundleLoader } from './CocosBundleLoader';

export type UiScreenInitializer = (
    route: UiRoute,
    node: Node,
    parameters: Readonly<Record<string, unknown>>,
) => void;

interface CachedScreen {
    readonly node: Node;
    readonly lease: CocosBundleLease;
}

/**
 * 将 UiRoute 映射到 Bundle 内 Prefab。
 *
 * 调用示例：`new CocosUiPresenter(layer, bundleLoader)`。
 * 性能说明：页面节点按路由缓存并隐藏复用，避免主菜单和结算页反复实例化。
 */
export class CocosUiPresenter implements NavigationPresenter {
    private readonly screens = new Map<string, CachedScreen>();
    private screenInitializer: UiScreenInitializer | null = null;
    private generation = 0;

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
            this.showCachedScreen(cached, route, parameters);
            return succeed(undefined);
        }

        const generation = this.generation;
        const bundleResult = await this.bundles.acquire(route.bundle);
        if (!bundleResult.ok) {
            return bundleResult;
        }

        const lease = bundleResult.value;
        let node: Node | undefined;
        let retained = false;
        try {
            if (generation !== this.generation) {
                return this.cancelledScreen();
            }
            const prefabResult = await this.loadPrefab(lease.bundle, route.prefab, route.bundle);
            if (!prefabResult.ok) {
                return prefabResult;
            }
            if (generation !== this.generation) {
                return this.cancelledScreen();
            }
            const loadedScreen = this.screens.get(route.key);
            if (loadedScreen !== undefined) {
                this.showCachedScreen(loadedScreen, route, parameters);
                return succeed(undefined);
            }

            node = instantiate(prefabResult.value);
            node.active = true;
            this.screenInitializer?.(route, node, parameters);
            this.layer.addChild(node);
            if (generation !== this.generation) {
                return this.cancelledScreen();
            }
            this.screens.set(route.key, { node, lease });
            retained = true;
            return succeed(undefined);
        } finally {
            if (!retained) {
                if (node !== undefined) {
                    node.active = false;
                    node.destroy();
                }
                lease.dispose();
            }
        }
    }

    public async hideScreen(route: UiRoute): Promise<void> {
        const screen = this.screens.get(route.key);
        if (screen !== undefined) {
            screen.node.active = false;
        }
    }

    public dispose(): void {
        this.generation += 1;
        this.screenInitializer = null;
        const screens = Array.from(this.screens.values());
        this.screens.clear();
        for (const { node, lease } of screens) {
            node.active = false;
            node.destroy();
            lease.dispose();
        }
    }

    private showCachedScreen(
        screen: CachedScreen,
        route: UiRoute,
        parameters: Readonly<Record<string, unknown>>,
    ): void {
        const { node } = screen;
        const wasActive = node.active;
        try {
            node.active = true;
            this.screenInitializer?.(route, node, parameters);
        } catch (error: unknown) {
            if (this.screens.get(route.key) === screen) {
                node.active = wasActive;
            }
            throw error;
        }
    }

    private cancelledScreen(): OperationResult<never> {
        return fail(
            new DomainError('UI presenter disposed while showing screen', 'ui-show-cancelled'),
        );
    }

    private loadPrefab(
        bundle: AssetManager.Bundle,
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
