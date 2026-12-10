import type { GameModule } from '../../kernel/contracts/GameModule';
import type { ModuleContext } from '../../kernel/contracts/ModuleContext';

import type { AppLifecycleService } from './AppLifecycleService';

export class AppLifecycleModule implements GameModule {
    public constructor(public readonly service: AppLifecycleService) {}

    public async install(_context: ModuleContext): Promise<void> {}

    public async start(): Promise<void> {
        this.service.start();
    }

    public async stop(): Promise<void> {
        this.service.enterBackground();
    }

    public async dispose(): Promise<void> {
        this.service.shutdown();
    }
}
