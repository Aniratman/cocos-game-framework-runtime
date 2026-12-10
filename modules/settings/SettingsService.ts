import type { Disposable } from '../../kernel/contracts/Disposable';
import { DomainError } from '../../kernel/contracts/DomainError';
import { fail, isFailure, succeed } from '../../kernel/contracts/OperationResult';
import type { OperationResult } from '../../kernel/contracts/OperationResult';

import type { SettingsPersistence } from './SettingsPersistence';
import type { SettingsRegistry } from './SettingsRegistry';
import type { SettingToken } from './SettingsToken';

type SettingListener = () => void;
type SettingsValues = Readonly<Record<string, unknown>>;

const CURRENT_SETTINGS_VERSION = 1;

export type SettingsMigration = (values: SettingsValues) => SettingsValues;

export interface SettingsInitializeOptions {
    readonly migrations?: Readonly<Record<number, SettingsMigration>>;
}

export interface SettingsChange {
    readonly key: string;
    readonly previous: unknown;
    readonly next: unknown;
}

export class SettingsService {
    private readonly values = new Map<string, unknown>();
    private readonly listeners = new Map<string, Set<SettingListener>>();
    private readonly changeListeners = new Set<(change: SettingsChange) => void>();
    private pendingWrite = Promise.resolve();

    public constructor(
        private readonly registry: SettingsRegistry,
        private readonly persistence: SettingsPersistence,
    ) {}

    public initialize(options: SettingsInitializeOptions = {}): Promise<OperationResult<void>> {
        return this.enqueue(() => this.load(options));
    }

    private async load(options: SettingsInitializeOptions = {}): Promise<OperationResult<void>> {
        const loaded = await this.persistence.load();
        if (isFailure(loaded)) {
            return loaded;
        }

        const migrated = this.migrate(loaded.value.version, loaded.value.values, options);
        if (isFailure(migrated)) {
            return migrated;
        }

        const candidate = this.toRecord();
        for (const token of this.registry.all()) {
            if (!(token.key in migrated.value)) {
                continue;
            }

            const value = migrated.value[token.key];
            if (token.validate(value)) {
                candidate[token.key] = value;
            }
        }

        if (loaded.value.version < CURRENT_SETTINGS_VERSION) {
            const saved = await this.persistence.save({
                version: CURRENT_SETTINGS_VERSION,
                values: candidate,
            });
            if (isFailure(saved)) {
                return saved;
            }
        }

        for (const token of this.registry.all()) {
            const previous = this.get(token);
            const value = candidate[token.key];
            if (value !== undefined) {
                this.values.set(token.key, value);
            }
            this.notifyChange(token.key, previous, this.get(token));
        }

        return succeed(undefined);
    }

    public get<T>(token: SettingToken<T>): T {
        this.registry.get(token);
        return (this.values.get(token.key) as T | undefined) ?? token.defaultValue;
    }

    public set<T>(token: SettingToken<T>, value: T): Promise<OperationResult<void>> {
        return this.enqueue(() => this.save(token, value));
    }

    private async save<T>(token: SettingToken<T>, value: T): Promise<OperationResult<void>> {
        this.registry.get(token);
        if (!token.validate(value)) {
            return fail(
                new DomainError(`Invalid setting value: ${token.key}`, 'invalid-setting-value'),
            );
        }

        const previous = this.get(token);
        const candidate = this.toRecord();
        candidate[token.key] = value;
        const saved = await this.persistence.save({
            version: CURRENT_SETTINGS_VERSION,
            values: candidate,
        });
        if (isFailure(saved)) {
            return saved;
        }

        this.values.set(token.key, value);
        this.notifyChange(token.key, previous, value);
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

    public observeChanges(listener: (change: SettingsChange) => void): Disposable {
        this.changeListeners.add(listener);
        return {
            dispose: () => {
                this.changeListeners.delete(listener);
            },
        };
    }

    private enqueue(
        operation: () => Promise<OperationResult<void>>,
    ): Promise<OperationResult<void>> {
        const next = this.pendingWrite.then(operation);
        this.pendingWrite = next.then(
            () => undefined,
            () => undefined,
        );
        return next;
    }

    private toRecord(): Record<string, unknown> {
        const record: Record<string, unknown> = {};
        for (const token of this.registry.all()) {
            record[token.key] = this.values.get(token.key) ?? token.defaultValue;
        }
        return record;
    }

    private migrate(
        version: number,
        values: SettingsValues,
        options: SettingsInitializeOptions,
    ): OperationResult<SettingsValues> {
        if (!Number.isInteger(version) || version < 0) {
            return fail(new DomainError('Settings version is invalid', 'invalid-settings-version'));
        }
        if (version > CURRENT_SETTINGS_VERSION) {
            return fail(
                new DomainError('Settings version is unsupported', 'unsupported-settings-version'),
            );
        }

        let migrated = values;
        for (let current = version; current < CURRENT_SETTINGS_VERSION; current += 1) {
            const migration = options.migrations?.[current];
            if (migration === undefined) {
                return fail(
                    new DomainError(
                        `Missing settings migration: ${current}`,
                        'missing-settings-migration',
                    ),
                );
            }

            try {
                migrated = migration(migrated);
            } catch (error: unknown) {
                return fail(
                    new DomainError(
                        error instanceof Error ? error.message : 'Settings migration failed',
                        'settings-migration-error',
                    ),
                );
            }
        }

        return succeed(migrated);
    }

    private notifyChange(key: string, previous: unknown, next: unknown): void {
        if (Object.is(previous, next)) {
            return;
        }

        for (const listener of this.listeners.get(key) ?? []) {
            listener();
        }
        for (const listener of this.changeListeners) {
            listener({
                key,
                previous,
                next,
            });
        }
    }
}
