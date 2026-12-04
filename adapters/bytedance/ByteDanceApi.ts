export interface ByteDanceSafeAreaRect {
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
    readonly left: number;
    readonly width: number;
    readonly height: number;
}

export interface ByteDanceWindowInfo {
    readonly safeArea?: ByteDanceSafeAreaRect;
    readonly windowWidth?: number;
    readonly windowHeight?: number;
}

export interface ByteDanceMemoryWarning {
    readonly level: number;
}

export interface ByteDanceApi {
    onHide?(listener: () => void): void;
    offHide?(listener: () => void): void;
    onShow?(listener: () => void): void;
    offShow?(listener: () => void): void;
    onMemoryWarning?(listener: (warning: ByteDanceMemoryWarning) => void): void;
    offMemoryWarning?(listener: (warning: ByteDanceMemoryWarning) => void): void;
    getSystemInfoSync?(): ByteDanceWindowInfo;
}
