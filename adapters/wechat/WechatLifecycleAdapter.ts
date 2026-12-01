import type { AppLifecycleService } from '@framework/app-lifecycle';
import type { Disposable } from '@framework/kernel';

import type { WechatApi } from './WechatApi';

/**
 * 将微信 hide/show 映射为应用生命周期状态。
 *
 * 调用示例：`const adapter = new WechatLifecycleAdapter(api, lifecycle); adapter.attach();`
 * 注意事项：适配器只处理前后台语义，不负责暂停战斗计时器；业务系统应观察 AppLifecycleService。
 */
export class WechatLifecycleAdapter {
    public constructor(
        private readonly api: WechatApi,
        private readonly lifecycle: AppLifecycleService,
    ) {}

    public attach(): Disposable {
        this.api.onHide?.(this.onHide);
        this.api.onShow?.(this.onShow);

        return {
            dispose: () => {
                this.api.offHide?.(this.onHide);
                this.api.offShow?.(this.onShow);
            },
        };
    }

    public readonly onHide = (): void => {
        this.lifecycle.enterBackground();
    };

    public readonly onShow = (): void => {
        this.lifecycle.enterForeground();
    };
}
