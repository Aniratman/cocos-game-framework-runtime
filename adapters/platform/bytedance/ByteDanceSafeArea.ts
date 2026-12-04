import type { ByteDanceApi } from './ByteDanceApi';

export interface ByteDanceSafeAreaInsets {
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
    readonly left: number;
}

export class ByteDanceSafeArea {
    public constructor(private readonly api: ByteDanceApi | null) {}

    public getInsets(): ByteDanceSafeAreaInsets {
        const info = this.api?.getSystemInfoSync?.();
        const safeArea = info?.safeArea;
        const height = info?.windowHeight ?? safeArea?.height ?? 0;
        const width = info?.windowWidth ?? safeArea?.width ?? 0;
        if (safeArea === undefined || width <= 0 || height <= 0) {
            return { top: 0, right: 0, bottom: 0, left: 0 };
        }

        return {
            top: Math.max(0, safeArea.top),
            right: Math.max(0, width - safeArea.right),
            bottom: Math.max(0, height - safeArea.bottom),
            left: Math.max(0, safeArea.left),
        };
    }
}
