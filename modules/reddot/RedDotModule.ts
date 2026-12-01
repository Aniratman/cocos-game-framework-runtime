import type { Disposable } from '../../kernel/contracts/Disposable';
import type { DomainError } from '../../kernel/contracts/DomainError';
import type { GameModule } from '../../kernel/contracts/GameModule';
import type { ModuleContext } from '../../kernel/contracts/ModuleContext';
import type { RuleService } from '../rules';

import type { RedDotPersistence } from './RedDotPersistence';
import type { RedDotService } from './RedDotService';

export class RedDotModule implements GameModule {
    private changeSubscription: Disposable | null = null;
    private ruleSubscription: Disposable | null = null;
    private lastSaveError: DomainError | null = null;
    private saveQueue = Promise.resolve();

    public constructor(
        public readonly service: RedDotService,
        private readonly persistence?: RedDotPersistence,
        private readonly rules?: RuleService,
    ) {}

    public async install(_context: ModuleContext): Promise<void> {}

    public async start(): Promise<void> {
        if (this.persistence !== undefined) {
            const loaded = await this.persistence.load();
            if (!loaded.ok && loaded.error.code !== 'save-not-found') {
                throw loaded.error;
            }
            if (loaded.ok) {
                const restored = this.service.restoreSnapshot(loaded.value);
                if (!restored.ok) {
                    throw restored.error;
                }
            }
        }

        this.ruleSubscription =
            this.rules?.observe(() => {
                this.service.refresh();
            }) ?? null;
        this.changeSubscription =
            this.persistence === undefined
                ? null
                : this.service.observeChanges(() => {
                      this.enqueuePersist();
                  });
        this.service.refresh();
    }

    public async stop(): Promise<void> {
        this.enqueuePersist();
        await this.saveQueue;
        if (this.lastSaveError !== null) {
            throw this.lastSaveError;
        }
    }

    public async dispose(): Promise<void> {
        this.changeSubscription?.dispose();
        this.ruleSubscription?.dispose();
        this.changeSubscription = null;
        this.ruleSubscription = null;
    }

    private enqueuePersist(): void {
        this.saveQueue = this.saveQueue.then(async () => {
            await this.persist();
        });
    }

    private async persist(): Promise<void> {
        if (this.persistence === undefined) {
            return;
        }

        const saved = await this.persistence.save(this.service.exportSnapshot());
        this.lastSaveError = saved.ok ? null : saved.error;
    }
}
