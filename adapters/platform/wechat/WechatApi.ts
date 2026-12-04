export interface WechatSafeAreaRect {
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
    readonly left: number;
    readonly width: number;
    readonly height: number;
}

export interface WechatWindowInfo {
    readonly safeArea?: WechatSafeAreaRect;
    readonly windowWidth?: number;
    readonly windowHeight?: number;
}

export interface WechatMemoryWarning {
    readonly level: number;
}

export interface WechatApi {
    onHide?(listener: () => void): void;
    offHide?(listener: () => void): void;
    onShow?(listener: () => void): void;
    offShow?(listener: () => void): void;
    onMemoryWarning?(listener: (warning: WechatMemoryWarning) => void): void;
    offMemoryWarning?(listener: (warning: WechatMemoryWarning) => void): void;
    getWindowInfo?(): WechatWindowInfo;
    getSystemInfoSync?(): WechatWindowInfo;
}
