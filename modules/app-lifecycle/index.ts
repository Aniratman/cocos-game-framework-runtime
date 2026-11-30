import { AppLifecycleModule } from './AppLifecycleModule';
import type { AppLifecycleService } from './AppLifecycleService';

export function installAppLifecycle(service: AppLifecycleService): AppLifecycleModule {
    return new AppLifecycleModule(service);
}

export { AppLifecycleModule } from './AppLifecycleModule';
export { AppLifecycleService } from './AppLifecycleService';
export { PauseToken } from './PauseToken';
export type { AppLifecycleState } from './AppLifecycleState';
