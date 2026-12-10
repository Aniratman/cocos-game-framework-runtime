import { DomainError } from '../../kernel/contracts/DomainError';

import type { SettingToken } from './SettingsToken';

export class SettingsRegistry {
    private readonly tokens = new Map<string, SettingToken<unknown>>();

    public register<T>(token: SettingToken<T>): void {
        if (this.tokens.has(token.key)) {
            throw new DomainError(`设置项重复注册：${token.key}`, 'duplicate-setting');
        }

        this.tokens.set(token.key, token as SettingToken<unknown>);
    }

    public has(key: string): boolean {
        return this.tokens.has(key);
    }

    public get<T>(token: SettingToken<T>): SettingToken<T> {
        const registered = this.tokens.get(token.key);
        if (registered === undefined) {
            throw new DomainError(`设置项未注册：${token.key}`, 'missing-setting');
        }

        return registered as SettingToken<T>;
    }

    public all(): readonly SettingToken<unknown>[] {
        return Array.from(this.tokens.values());
    }
}
