import type { OperationResult } from '../../kernel/contracts/OperationResult';

import type { UiRoute } from './UiRoute';

export interface NavigationPresenter {
    showScreen(
        route: UiRoute,
        parameters: Readonly<Record<string, unknown>>,
    ): Promise<OperationResult<void>>;
    hideScreen(route: UiRoute): Promise<void>;
}
