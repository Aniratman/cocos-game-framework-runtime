import type { GameModule } from '../../kernel/contracts/GameModule';
import type { ModuleContext } from '../../kernel/contracts/ModuleContext';

import type { GuideService } from './GuideService';

export class GuideModule implements GameModule {
    public constructor(public readonly service: GuideService) {}

    public async install(_context: ModuleContext): Promise<void> {}

    public async start(): Promise<void> {}

    public async stop(): Promise<void> {
        await this.service.dispose();
    }

    public async dispose(): Promise<void> {
        await this.service.dispose();
    }
}
