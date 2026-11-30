import type { GameModule } from '../../kernel/contracts/GameModule';
import type { ModuleContext } from '../../kernel/contracts/ModuleContext';

import type { SettingsService } from './SettingsService';

export class SettingsModule implements GameModule {
    public constructor(public readonly service: SettingsService) {}

    public async install(_context: ModuleContext): Promise<void> {}

    public async start(): Promise<void> {
        await this.service.initialize();
    }

    public async stop(): Promise<void> {}

    public async dispose(): Promise<void> {}
}
