import type { AppLifecycleService } from '@framework/app-lifecycle';
import { ByteDancePlatformService } from '@framework/bytedance';
import { WebPlatformService } from '@framework/web';
import { WechatPlatformService } from '@framework/wechat';

import { selectRuntimePlatform } from './PlatformKind';
import type { RuntimePlatformService } from './RuntimePlatformService';

export function createRuntimePlatformService(
    appLifecycle: AppLifecycleService,
    platform: string,
): RuntimePlatformService | null {
    switch (selectRuntimePlatform(platform)) {
        case 'wechat':
            return WechatPlatformService.create(appLifecycle);
        case 'bytedance':
            return ByteDancePlatformService.create(appLifecycle);
        case 'web':
            return WebPlatformService.create(appLifecycle);
        case 'native':
            return null;
    }
}
