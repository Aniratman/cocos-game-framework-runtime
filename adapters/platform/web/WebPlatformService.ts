import type { AppLifecycleService } from '@framework/app-lifecycle';
import type { Disposable } from '@framework/kernel';

export interface WebDocument {
    readonly hidden: boolean;
    addEventListener(type: 'visibilitychange', listener: () => void): void;
    removeEventListener(type: 'visibilitychange', listener: () => void): void;
}

export class WebPlatformService {
    public readonly kind = 'web' as const;
    private disposable: Disposable | null = null;

    private constructor(
        private readonly lifecycle: AppLifecycleService,
        private readonly documentApi: WebDocument | null,
    ) {}

    public static create(
        lifecycle: AppLifecycleService,
        documentApi: WebDocument | null = getWebDocument(),
    ): WebPlatformService {
        return new WebPlatformService(lifecycle, documentApi);
    }

    public start(): void {
        this.stop();
        const documentApi = this.documentApi;
        if (documentApi === null) {
            return;
        }
        documentApi.addEventListener('visibilitychange', this.onVisibilityChange);
        this.disposable = {
            dispose: () => {
                documentApi.removeEventListener('visibilitychange', this.onVisibilityChange);
            },
        };
    }

    public stop(): void {
        this.disposable?.dispose();
        this.disposable = null;
    }

    private readonly onVisibilityChange = (): void => {
        if (this.documentApi?.hidden === true) {
            this.lifecycle.enterBackground();
        } else {
            this.lifecycle.enterForeground();
        }
    };
}

export function getWebDocument(): WebDocument | null {
    const scope = globalThis as unknown as {
        readonly document?: WebDocument;
    };
    return scope.document ?? null;
}
