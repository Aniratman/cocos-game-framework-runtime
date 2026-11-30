import type { NavigationService } from './NavigationService';
import type { NotificationService } from './NotificationService';
import { UIFlowModule } from './UIFlowModule';

export function installUiFlow(
    navigation: NavigationService,
    notifications: NotificationService,
): UIFlowModule {
    return new UIFlowModule(navigation, notifications);
}

export { NavigationService } from './NavigationService';
export { NotificationService } from './NotificationService';
export { UIFlowModule } from './UIFlowModule';
export type { NavigationPresenter } from './NavigationPresenter';
export type { UiRoute } from './UiRoute';
