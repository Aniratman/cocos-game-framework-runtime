import type { AppLifecycleService } from '@framework/app-lifecycle';
import type { Disposable } from '@framework/kernel';

import type { ByteDanceApi } from './ByteDanceApi';

export class ByteDanceLifecycleAdapter {
    public constructor(
        private readonly api: ByteDanceApi,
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
