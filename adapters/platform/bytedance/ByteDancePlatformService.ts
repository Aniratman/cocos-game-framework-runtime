import type { AppLifecycleService } from '@framework/app-lifecycle';
import type { Disposable } from '@framework/kernel';

import type { ByteDanceApi } from './ByteDanceApi';
import { ByteDanceLifecycleAdapter } from './ByteDanceLifecycleAdapter';
import { ByteDanceMemoryAdapter } from './ByteDanceMemoryAdapter';
import { ByteDanceSafeArea } from './ByteDanceSafeArea';

export class ByteDancePlatformService {
    public readonly kind = 'bytedance' as const;
    private readonly disposables: Disposable[] = [];

    private constructor(
        public readonly lifecycle: ByteDanceLifecycleAdapter,
        public readonly memory: ByteDanceMemoryAdapter,
        public readonly safeArea: ByteDanceSafeArea,
    ) {}

    public static create(appLifecycle: AppLifecycleService): ByteDancePlatformService | null {
        const api = getByteDanceApi();
        if (api === null) {
            return null;
        }
        return new ByteDancePlatformService(
            new ByteDanceLifecycleAdapter(api, appLifecycle),
            new ByteDanceMemoryAdapter(api),
            new ByteDanceSafeArea(api),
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

export function getByteDanceApi(): ByteDanceApi | null {
    const scope = globalThis as unknown as {
        readonly tt?: ByteDanceApi;
    };
    return scope.tt ?? null;
}
