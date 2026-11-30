import type { GameModule } from '../../kernel/contracts/GameModule';
import type { ModuleContext } from '../../kernel/contracts/ModuleContext';

import type { AssetContainerService } from './AssetContainerService';
import { AssetTransaction } from './AssetTransaction';

export class UserAssetModule implements GameModule {
    public constructor(public readonly containers: AssetContainerService) {}

    public begin(idempotencyKey: string): AssetTransaction {
        return new AssetTransaction(idempotencyKey, this.containers);
    }

    public async install(_context: ModuleContext): Promise<void> {}

    public async start(): Promise<void> {}

    public async stop(): Promise<void> {}

    public async dispose(): Promise<void> {}
}
