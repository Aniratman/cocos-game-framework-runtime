import type { GameModule } from '../../kernel/contracts/GameModule';
import type { ModuleContext } from '../../kernel/contracts/ModuleContext';

import type { QuestService } from './QuestService';

export class QuestModule implements GameModule {
    public constructor(public readonly service: QuestService) {}

    public async install(_context: ModuleContext): Promise<void> {}

    public async start(): Promise<void> {}

    public async stop(): Promise<void> {}

    public async dispose(): Promise<void> {}
}
