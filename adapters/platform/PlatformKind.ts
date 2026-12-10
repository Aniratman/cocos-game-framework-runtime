export type RuntimePlatformKind = 'web' | 'wechat' | 'bytedance' | 'native';

export function selectRuntimePlatform(platform: string): RuntimePlatformKind {
    switch (platform.toUpperCase()) {
        case 'WECHAT_GAME':
        case 'WECHAT_MINI_PROGRAM':
            return 'wechat';
        case 'BYTEDANCE_MINI_GAME':
            return 'bytedance';
        case 'DESKTOP_BROWSER':
        case 'MOBILE_BROWSER':
        case 'EDITOR_PAGE':
        case 'EDITOR_CORE':
        case 'UNKNOWN':
            return 'web';
        default:
            return 'native';
    }
}
