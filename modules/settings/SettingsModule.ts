import type { GameModule } from '../../kernel/contracts/GameModule';
import type { ModuleContext } from '../../kernel/contracts/ModuleContext';

import type { SettingsInitializeOptions, SettingsService } from './SettingsService';

export class SettingsModule implements GameModule {
    public constructor(
        public readonly service: SettingsService,
        private readonly options: SettingsInitializeOptions = {},
    ) {}

    public async install(_context: ModuleContext): Promise<void> {}

    public async start(): Promise<void> {
        const result = await this.service.initialize(this.options);
        if (!result.ok) {
            throw result.error;
        }
    }

    public async stop(): Promise<void> {}

    public async dispose(): Promise<void> {}
}
