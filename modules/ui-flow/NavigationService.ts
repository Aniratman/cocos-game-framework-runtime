import type { CancelToken } from '../../kernel/async';
import { DomainError } from '../../kernel/contracts/DomainError';
import { fail, isFailure, succeed } from '../../kernel/contracts/OperationResult';
import type { OperationResult } from '../../kernel/contracts/OperationResult';

import { ModalStack } from './ModalStack';
import type { NavigationPresenter, NavigationScreen } from './NavigationPresenter';
import { ScreenRouter } from './ScreenRouter';
import type { UiRoute } from './UiRoute';

interface OpenScreen {
    readonly key: string;
    readonly screen: NavigationScreen;
    readonly ownsInstance: boolean;
}

export class NavigationService {
    private readonly router = new ScreenRouter();
    private readonly modals = new ModalStack<OpenScreen>();
    private readonly screens: OpenScreen[] = [];

    public constructor(
        private readonly routes: ReadonlyMap<string, UiRoute>,
        private readonly presenter: NavigationPresenter,
    ) {}

    public push(
        key: string,
        parameters: Readonly<Record<string, unknown>>,
        token: CancelToken,
    ): Promise<OperationResult<void>> {
        const route = this.routes.get(key);
        if (route === undefined) {
            return Promise.resolve(
                fail(new DomainError(`未知页面路由：${key}`, 'missing-ui-route')),
            );
        }

        if (token.isCancelled) {
            return Promise.resolve(
                fail(new DomainError('页面跳转已取消', 'ui-navigation-cancelled')),
            );
        }

        return this.router.enqueue(async () => {
            if (token.isCancelled) {
                return fail(new DomainError('页面跳转已取消', 'ui-navigation-cancelled'));
            }

            const alreadyOpen = this.isOpen(key);
            const result = await this.show(route, parameters);
            if (isFailure(result)) {
                return result;
            }

            if (token.isCancelled) {
                if (result.value.ownsInstance || !alreadyOpen) {
                    const hidden = await this.hide(result.value);
                    if (isFailure(hidden)) {
                        return hidden;
                    }
                }
                return fail(new DomainError('页面跳转已取消', 'ui-navigation-cancelled'));
            }

            this.screens.push(result.value);
            return succeed(undefined);
        });
    }

    public back(): Promise<OperationResult<void>> {
        return this.router.enqueue(async () => {
            const modal = this.modals.top;
            if (modal !== null) {
                const result = await this.hide(modal);
                if (!isFailure(result)) {
                    this.modals.pop();
                }
                return result;
            }

            const screen = this.screens[this.screens.length - 1];
            if (screen === undefined || this.screens.length <= 1) {
                return fail(new DomainError('页面栈不能继续返回', 'ui-back-at-root'));
            }

            const result = await this.hide(screen);
            if (!isFailure(result)) {
                this.screens.pop();
            }
            return result;
        });
    }

    public async openModal(
        key: string,
        parameters: Readonly<Record<string, unknown>>,
    ): Promise<OperationResult<void>> {
        const route = this.routes.get(key);
        if (route === undefined) {
            return fail(new DomainError(`未知弹窗路由：${key}`, 'missing-ui-route'));
        }

        return this.router.enqueue(async () => {
            const result = await this.show(route, parameters);
            if (!isFailure(result)) {
                this.modals.push(result.value);
            }
            return isFailure(result) ? result : succeed(undefined);
        });
    }

    public getScreenStack(): readonly string[] {
        return this.screens.map(({ key }) => key);
    }

    private isOpen(key: string): boolean {
        return this.screens.some((screen) => screen.key === key) || this.modals.has(key);
    }

    private async show(
        route: UiRoute,
        parameters: Readonly<Record<string, unknown>>,
    ): Promise<OperationResult<OpenScreen>> {
        if (route.allowDuplicate && this.presenter.openScreen === undefined) {
            return fail(
                new DomainError(`页面不支持多开：${route.key}`, 'unsupported-duplicate-screen'),
            );
        }
        if (!route.allowDuplicate && this.isOpen(route.key)) {
            return fail(new DomainError(`页面禁止重复打开：${route.key}`, 'duplicate-screen'));
        }
        try {
            if (this.presenter.openScreen !== undefined) {
                const opened = await this.presenter.openScreen(route, parameters);
                return isFailure(opened)
                    ? opened
                    : succeed({ key: route.key, screen: opened.value, ownsInstance: true });
            }
            const shown = await this.presenter.showScreen(route, parameters);
            return isFailure(shown)
                ? shown
                : succeed({
                      key: route.key,
                      screen: { close: () => this.presenter.hideScreen(route) },
                      ownsInstance: false,
                  });
        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : '页面打开失败';
            return fail(new DomainError(message, 'ui-show-error'));
        }
    }

    private async hide(entry: OpenScreen): Promise<OperationResult<void>> {
        try {
            await entry.screen.close();
            return succeed(undefined);
        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : '页面关闭失败';
            return fail(new DomainError(message, 'ui-hide-error'));
        }
    }
}
