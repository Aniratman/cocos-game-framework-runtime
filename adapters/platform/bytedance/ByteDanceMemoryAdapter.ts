import type { Disposable } from '@framework/kernel';

import type { ByteDanceApi, ByteDanceMemoryWarning } from './ByteDanceApi';

type MemoryWarningListener = (level: number) => void;

export class ByteDanceMemoryAdapter {
    private readonly listeners = new Set<MemoryWarningListener>();
    private warnedLevel = 0;

    public constructor(private readonly api: ByteDanceApi) {}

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

    private readonly onWarning = (warning: ByteDanceMemoryWarning): void => {
        this.warnedLevel = Math.max(this.warnedLevel, warning.level);
        for (const listener of this.listeners) {
            listener(warning.level);
        }
    };
}
