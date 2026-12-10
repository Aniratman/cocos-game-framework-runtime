import type { GameModule, ModuleContext } from '@framework/kernel';

import type { WechatPlatformService } from './WechatPlatformService';

export class WechatPlatformModule implements GameModule {
    public constructor(private readonly platform: WechatPlatformService | null) {}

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
