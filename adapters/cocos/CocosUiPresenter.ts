import { DomainError, fail, succeed } from '@framework/kernel';
import type { OperationResult } from '@framework/kernel';
import type { NavigationPresenter, NavigationScreen, UiRoute } from '@framework/ui-flow';
import { instantiate, Prefab } from 'cc';
import type { Node } from 'cc';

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
 * showScreen 按路由缓存节点，openScreen 为每条导航记录创建独立实例。
 */
export class CocosUiPresenter implements NavigationPresenter {
    private readonly instances = new Set<CachedScreen>();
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
        const result = await this.show(route, parameters, true);
        return result.ok ? succeed(undefined) : result;
    }

    public async openScreen(
        route: UiRoute,
        parameters: Readonly<Record<string, unknown>>,
    ): Promise<OperationResult<NavigationScreen>> {
        const result = await this.show(route, parameters, false);
        if (!result.ok) {
            return result;
        }
        if (!this.instances.has(result.value)) {
            return this.cancelledScreen();
        }
        return succeed({
            close: async () => {
                this.release(result.value);
            },
        });
    }

    private async show(
        route: UiRoute,
        parameters: Readonly<Record<string, unknown>>,
        cache: boolean,
    ): Promise<OperationResult<CachedScreen>> {
        const cached = cache ? this.screens.get(route.key) : undefined;
        if (cached !== undefined) {
            this.showCachedScreen(cached, route, parameters);
            return succeed(cached);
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
            const prefabResult = await this.bundles.loadAsset(lease.bundle, route.prefab, Prefab);
            if (!prefabResult.ok) {
                const error = new DomainError(prefabResult.error.message, 'ui-prefab-load-error');
                error.cause = prefabResult.error;
                return fail(error);
            }
            if (generation !== this.generation) {
                return this.cancelledScreen();
            }
            const loadedScreen = cache ? this.screens.get(route.key) : undefined;
            if (loadedScreen !== undefined) {
                this.showCachedScreen(loadedScreen, route, parameters);
                return succeed(loadedScreen);
            }

            node = instantiate(prefabResult.value);
            node.active = true;
            this.screenInitializer?.(route, node, parameters);
            this.layer.addChild(node);
            if (generation !== this.generation) {
                return this.cancelledScreen();
            }
            const screen = { node, lease };
            this.instances.add(screen);
            if (cache) {
                this.screens.set(route.key, screen);
            }
            retained = true;
            return succeed(screen);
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
        this.screens.clear();
        for (const screen of this.instances) {
            this.release(screen);
        }
    }

    private release(screen: CachedScreen): void {
        if (this.instances.delete(screen)) {
            screen.node.active = false;
            screen.node.destroy();
            screen.lease.dispose();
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
            if (this.screens.get(route.key) === screen) {
                node.setSiblingIndex(-1);
            }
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
}
