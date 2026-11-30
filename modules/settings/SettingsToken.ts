export interface SettingTokenOptions<T> {
    readonly validate?: (value: T) => boolean;
}

export class SettingToken<T> {
    public readonly key: string;
    public readonly defaultValue: T;
    private readonly validator: ((value: T) => boolean) | null;

    public constructor(key: string, defaultValue: T, options: SettingTokenOptions<T> = {}) {
        if (key.trim().length === 0) {
            throw new Error('设置键不能为空');
        }

        this.key = key;
        this.defaultValue = defaultValue;
        this.validator = options.validate ?? null;
    }

    public validate(value: T): boolean {
        return this.validator?.(value) ?? true;
    }
}
