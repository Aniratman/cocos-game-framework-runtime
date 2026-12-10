import type { WechatApi } from './WechatApi';

export interface WechatSafeAreaInsets {
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
    readonly left: number;
}

/**
 * 读取微信安全区并转换为 CSS 方向的内边距。
 *
 * 调用示例：`safeArea.getInsets()`；没有微信 API 时返回全零占位值。
 */
export class WechatSafeArea {
    public constructor(private readonly api: WechatApi | null) {}

    public getInsets(): WechatSafeAreaInsets {
        const info = this.api?.getWindowInfo?.() ?? this.api?.getSystemInfoSync?.();
        const safeArea = info?.safeArea;
        const height = info?.windowHeight ?? safeArea?.height ?? 0;
        const width = info?.windowWidth ?? safeArea?.width ?? 0;
        if (safeArea === undefined || width <= 0 || height <= 0) {
            return {
                top: 0,
                right: 0,
                bottom: 0,
                left: 0,
            };
        }

        return {
            top: Math.max(0, safeArea.top),
            right: Math.max(0, width - safeArea.right),
            bottom: Math.max(0, height - safeArea.bottom),
            left: Math.max(0, safeArea.left),
        };
    }
}
