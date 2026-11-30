import type { CancelToken } from '../../kernel/contracts/CancelToken';
import { DomainError } from '../../kernel/contracts/DomainError';
import { fail, isFailure, succeed } from '../../kernel/contracts/OperationResult';
import type { OperationResult } from '../../kernel/contracts/OperationResult';

import { ModalStack } from './ModalStack';
import type { NavigationPresenter } from './NavigationPresenter';
import { ScreenRouter } from './ScreenRouter';
import type { UiRoute } from './UiRoute';

export class NavigationService {
    private readonly router = new ScreenRouter();
    private readonly modals = new ModalStack();
    private readonly screens: string[] = [];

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

        if (!route.allowDuplicate && this.screens.includes(key)) {
            return Promise.resolve(
                fail(new DomainError(`页面禁止重复打开：${key}`, 'duplicate-screen')),
            );
        }

        return this.router.enqueue(async () => {
            token.throwIfCancelled();
            const result = await this.presenter.showScreen(route, parameters);
            if (isFailure(result)) {
                return result;
            }

            this.screens.push(key);
            return succeed(undefined);
        });
    }

    public async back(): Promise<OperationResult<void>> {
        const modal = this.modals.pop();
        if (modal !== null) {
            await this.presenter.hideScreen(modal);
            return succeed(undefined);
        }

        if (this.screens.length <= 1) {
            return fail(new DomainError('页面栈不能继续返回', 'ui-back-at-root'));
        }

        const key = this.screens.pop();
        if (key === undefined) {
            return succeed(undefined);
        }

        const route = this.routes.get(key);
        if (route !== undefined) {
            await this.presenter.hideScreen(route);
        }

        return succeed(undefined);
    }

    public async openModal(
        key: string,
        parameters: Readonly<Record<string, unknown>>,
    ): Promise<OperationResult<void>> {
        const route = this.routes.get(key);
        if (route === undefined) {
            return fail(new DomainError(`未知弹窗路由：${key}`, 'missing-ui-route'));
        }

        const result = await this.presenter.showScreen(route, parameters);
        if (!isFailure(result)) {
            this.modals.push(route);
        }
        return result;
    }

    public getScreenStack(): readonly string[] {
        return [...this.screens];
    }
}
