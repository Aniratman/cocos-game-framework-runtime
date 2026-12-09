import type { OperationResult } from '../../kernel/contracts/OperationResult';

import type { UiRoute } from './UiRoute';

export interface NavigationScreen {
    close(): Promise<void>;
}

export interface NavigationPresenter {
    openScreen?(
        route: UiRoute,
        parameters: Readonly<Record<string, unknown>>,
    ): Promise<OperationResult<NavigationScreen>>;
    showScreen(
        route: UiRoute,
        parameters: Readonly<Record<string, unknown>>,
    ): Promise<OperationResult<void>>;
    hideScreen(route: UiRoute): Promise<void>;
}
