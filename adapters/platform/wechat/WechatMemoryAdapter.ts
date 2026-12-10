import type { Disposable } from '@framework/kernel';

import type { WechatApi } from './WechatApi';

type MemoryWarningListener = (level: number) => void;

/**
 * 微信内存告警入口。
 *
 * 调用示例：`const disposable = memory.attach(); memory.observe(level => texCache.trim(level));`
 * 性能说明：告警回调只广播等级，禁止在回调内同步执行重资源加载。
 */
export class WechatMemoryAdapter {
    private readonly listeners = new Set<MemoryWarningListener>();
    private warnedLevel = 0;

    public constructor(private readonly api: WechatApi) {}

    public attach(): Disposable {
        this.api.onMemoryWarning?.(this.onWarning);
        return {
            dispose: () => {
                this.api.offMemoryWarning?.(this.onWarning);
                this.listeners.clear();
            },
        };
    }

    public observe(listener: MemoryWarningListener): Disposable {
        this.listeners.add(listener);
        return {
            dispose: () => {
                this.listeners.delete(listener);
            },
        };
    }

    public get lastWarningLevel(): number {
        return this.warnedLevel;
    }

    private readonly onWarning = (warning: import('./WechatApi').WechatMemoryWarning): void => {
        this.warnedLevel = Math.max(this.warnedLevel, warning.level);
        for (const listener of this.listeners) {
            listener(warning.level);
        }
    };
}
