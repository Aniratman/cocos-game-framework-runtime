import type { RuntimePlatformKind } from './PlatformKind';

export interface RuntimePlatformService {
    readonly kind: RuntimePlatformKind;
    start(): void;
    stop(): void;
}
