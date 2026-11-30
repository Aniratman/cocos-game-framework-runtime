import type { GameModule } from '../../kernel/contracts/GameModule';
import type { ModuleContext } from '../../kernel/contracts/ModuleContext';

import type { RuleService } from './RuleService';

export class RulesModule implements GameModule {
    public constructor(public readonly service: RuleService) {}

    public async install(_context: ModuleContext): Promise<void> {}

    public async start(): Promise<void> {}

    public async stop(): Promise<void> {}

    public async dispose(): Promise<void> {}
}
