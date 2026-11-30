import type { GameModule } from '../../kernel/contracts/GameModule';
import type { ModuleContext } from '../../kernel/contracts/ModuleContext';

import type { AudioService } from './AudioService';

export class AudioModule implements GameModule {
    public constructor(public readonly service: AudioService) {}

    public async install(_context: ModuleContext): Promise<void> {}

    public async start(): Promise<void> {}

    public async stop(): Promise<void> {
        this.service.pauseAll();
    }

    public async dispose(): Promise<void> {
        this.service.dispose();
    }
}
