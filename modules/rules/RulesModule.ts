import type { Disposable } from '../../kernel/contracts/Disposable';
import type { GameModule } from '../../kernel/contracts/GameModule';
import type { ModuleContext } from '../../kernel/contracts/ModuleContext';

import type { RuleService } from './RuleService';

export class RulesModule implements GameModule {
    private readonly subscriptions: Disposable[] = [];

    public constructor(public readonly service: RuleService) {}

    public async install(context: ModuleContext): Promise<void> {
        for (const event of this.service.eventNames()) {
            this.subscriptions.push(
                context.events.on(event, () => {
                    this.service.recordEvent(event);
                }),
            );
        }
    }

    public async start(): Promise<void> {}

    public async stop(): Promise<void> {}

    public async dispose(): Promise<void> {
        for (const subscription of this.subscriptions.splice(0)) {
            subscription.dispose();
        }
    }
}
