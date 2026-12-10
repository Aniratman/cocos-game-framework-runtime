import { LoadingService } from './LoadingService';
import { NavigationService } from './NavigationService';
import { NotificationService } from './NotificationService';
import { UIFlowModule } from './UIFlowModule';

export function installUiFlow(
    navigation: NavigationService,
    notifications: NotificationService,
    loading: LoadingService,
): UIFlowModule {
    return new UIFlowModule(navigation, notifications, loading);
}

export { LoadingService } from './LoadingService';
export type { LoadingError, LoadingSnapshot, LoadingState } from './LoadingService';
export { NavigationService } from './NavigationService';
export { NotificationService } from './NotificationService';
export { UIFlowModule } from './UIFlowModule';
export type { NavigationPresenter, NavigationScreen } from './NavigationPresenter';
export type { UiRoute } from './UiRoute';
