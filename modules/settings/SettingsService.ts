import type { Disposable } from '../../kernel/contracts/Disposable';
import { DomainError } from '../../kernel/contracts/DomainError';
import { fail, isFailure, succeed } from '../../kernel/contracts/OperationResult';
import type { OperationResult } from '../../kernel/contracts/OperationResult';

import type { SettingsPersistence } from './SettingsPersistence';
import type { SettingsRegistry } from './SettingsRegistry';
import type { SettingToken } from './SettingsToken';

type SettingListener = () => void;

export class SettingsService {
    private readonly values = new Map<string, unknown>();
    private readonly listeners = new Map<string, Set<SettingListener>>();

    public constructor(
        private readonly registry: SettingsRegistry,
        private readonly persistence: SettingsPersistence,
    ) {}

    public async initialize(): Promise<OperationResult<void>> {
        const loaded = await this.persistence.load();
        if (isFailure(loaded)) {
            return loaded;
        }

        for (const token of this.registry.all()) {
            if (!(token.key in loaded.value)) {
                continue;
            }

            const value = loaded.value[token.key];
            if (token.validate(value)) {
                this.values.set(token.key, value);
            }
        }

        return succeed(undefined);
    }

    public get<T>(token: SettingToken<T>): T {
        this.registry.get(token);
        return (this.values.get(token.key) as T | undefined) ?? token.defaultValue;
    }

    public async set<T>(token: SettingToken<T>, value: T): Promise<OperationResult<void>> {
        this.registry.get(token);
        if (!token.validate(value)) {
            return fail(new DomainError(`设置值非法：${token.key}`, 'invalid-setting-value'));
        }

        const candidate = this.toRecord();
        candidate[token.key] = value;
        const saved = await this.persistence.save(candidate);
        if (isFailure(saved)) {
            return saved;
        }

        this.values.set(token.key, value);
        for (const listener of this.listeners.get(token.key) ?? []) {
            listener();
        }

        return succeed(undefined);
    }

    public observe<T>(token: SettingToken<T>, listener: SettingListener): Disposable {
        this.registry.get(token);
        const listeners = this.listeners.get(token.key) ?? new Set<SettingListener>();
        listeners.add(listener);
        this.listeners.set(token.key, listeners);

        return {
            dispose: () => {
                listeners.delete(listener);
            },
        };
    }

    private toRecord(): Record<string, unknown> {
        const record: Record<string, unknown> = {};
        for (const token of this.registry.all()) {
            record[token.key] = this.values.get(token.key) ?? token.defaultValue;
        }
        return record;
    }
}
