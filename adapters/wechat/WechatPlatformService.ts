import type { AppLifecycleService } from '@framework/app-lifecycle';
import type { Disposable } from '@framework/kernel';

import type { WechatApi } from './WechatApi';
import { WechatLifecycleAdapter } from './WechatLifecycleAdapter';
import { WechatMemoryAdapter } from './WechatMemoryAdapter';
import { WechatSafeArea } from './WechatSafeArea';

/**
 * 微信小游戏平台服务集合。
 *
 * 调用示例：`const service = WechatPlatformService.create(lifecycle); service.start();`
 * 注意事项：非微信环境返回 null，调用方不应把微信能力当成通用运行时前置条件。
 */
export class WechatPlatformService {
    public readonly kind = 'wechat' as const;
    private readonly disposables: Disposable[] = [];

    private constructor(
        public readonly lifecycle: WechatLifecycleAdapter,
        public readonly memory: WechatMemoryAdapter,
        public readonly safeArea: WechatSafeArea,
    ) {}

    public static create(appLifecycle: AppLifecycleService): WechatPlatformService | null {
        const api = getWechatApi();
        if (api === null) {
            return null;
        }

        return new WechatPlatformService(
            new WechatLifecycleAdapter(api, appLifecycle),
            new WechatMemoryAdapter(api),
            new WechatSafeArea(api),
        );
    }

    public start(): void {
        this.stop();
        this.disposables.push(this.lifecycle.attach(), this.memory.attach());
    }

    public stop(): void {
        for (const disposable of this.disposables.splice(0)) {
            disposable.dispose();
        }
    }
}

export function getWechatApi(): WechatApi | null {
    const scope = globalThis as unknown as {
        readonly wx?: WechatApi;
    };
    return scope.wx ?? null;
}
