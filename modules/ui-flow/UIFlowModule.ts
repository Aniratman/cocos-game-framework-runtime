import type { GameModule } from '../../kernel/contracts/GameModule';
import type { ModuleContext } from '../../kernel/contracts/ModuleContext';

import type { LoadingService } from './LoadingService';
import type { NavigationService } from './NavigationService';
import type { NotificationService } from './NotificationService';

export class UIFlowModule implements GameModule {
    public constructor(
        public readonly navigation: NavigationService,
        public readonly notifications: NotificationService,
        public readonly loading: LoadingService,
    ) {}

    public async install(_context: ModuleContext): Promise<void> {}

    public async start(): Promise<void> {}

    public async stop(): Promise<void> {}

    public async dispose(): Promise<void> {
        this.notifications.drain();
        this.loading.dispose();
    }
}
