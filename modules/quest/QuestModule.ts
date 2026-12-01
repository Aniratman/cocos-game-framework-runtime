import type { Disposable } from '../../kernel/contracts/Disposable';
import type { DomainError } from '../../kernel/contracts/DomainError';
import type { GameModule } from '../../kernel/contracts/GameModule';
import type { ModuleContext } from '../../kernel/contracts/ModuleContext';

import type { QuestPersistence } from './QuestPersistence';
import type { QuestService } from './QuestService';

export class QuestModule implements GameModule {
    private readonly subscriptions: Disposable[] = [];
    private changeSubscription: Disposable | null = null;
    private lastSaveError: DomainError | null = null;
    private saveQueue = Promise.resolve();

    public constructor(
        public readonly service: QuestService,
        private readonly persistence?: QuestPersistence,
    ) {}

    public async install(context: ModuleContext): Promise<void> {
        for (const event of this.service.eventNames()) {
            this.subscriptions.push(
                context.events.on(event, (payload) => {
                    void this.service.handleEvent(event, payload);
                }),
            );
        }
    }

    public async start(): Promise<void> {
        if (this.persistence === undefined) {
            return;
        }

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

        this.changeSubscription = this.service.observeChanges(() => {
            this.enqueuePersist();
        });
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
        this.changeSubscription = null;
        for (const subscription of this.subscriptions.splice(0)) {
            subscription.dispose();
        }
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
