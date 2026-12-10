import type { GameModule } from '../../kernel/contracts/GameModule';
import type { ModuleContext } from '../../kernel/contracts/ModuleContext';
import type { OperationResult } from '../../kernel/contracts/OperationResult';

import type { AssetContainerService, UserAssetSnapshot } from './AssetContainerService';
import { AssetTransaction } from './AssetTransaction';

export interface UserAssetPersistence {
    load(): Promise<OperationResult<UserAssetSnapshot>>;
    save(snapshot: UserAssetSnapshot): Promise<OperationResult<void>>;
}

export class UserAssetModule implements GameModule {
    public constructor(
        public readonly containers: AssetContainerService,
        private readonly persistence?: UserAssetPersistence,
    ) {}

    public begin(idempotencyKey: string): AssetTransaction {
        return new AssetTransaction(idempotencyKey, this.containers);
    }

    public async install(_context: ModuleContext): Promise<void> {}

    public async start(): Promise<void> {
        if (this.persistence === undefined) {
            return;
        }

        const loaded = await this.persistence.load();
        if (!loaded.ok) {
            if (loaded.error.code === 'save-not-found') {
                return;
            }
            throw loaded.error;
        }

        const restored = this.containers.restoreSnapshot(loaded.value);
        if (!restored.ok) {
            throw restored.error;
        }
    }

    public async stop(): Promise<void> {
        if (this.persistence === undefined) {
            return;
        }

        const saved = await this.persistence.save(this.containers.exportSnapshot());
        if (!saved.ok) {
            throw saved.error;
        }
    }

    public async dispose(): Promise<void> {}
}
