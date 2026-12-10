import type { GameModule, ModuleContext } from '@framework/kernel';

import type { RuntimePlatformService } from './RuntimePlatformService';

export class PlatformModule implements GameModule {
    public constructor(private readonly platform: RuntimePlatformService | null) {}

    public async install(_context: ModuleContext): Promise<void> {}

    public async start(): Promise<void> {
        this.platform?.start();
    }

    public async stop(): Promise<void> {
        this.platform?.stop();
    }

    public async dispose(): Promise<void> {
        this.platform?.stop();
    }
}
