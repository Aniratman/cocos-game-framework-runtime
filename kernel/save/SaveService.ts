import { DomainError } from '../contracts/DomainError';
import { fail, isFailure, succeed } from '../contracts/OperationResult';
import type { OperationResult } from '../contracts/OperationResult';

import type { SaveCodec } from './SaveCodec';
import type { SaveEnvelope } from './SaveEnvelope';
import type { SaveStorage } from './SaveStorage';

const CURRENT_FORMAT_VERSION = 1;

const keyQueues = new WeakMap<SaveStorage, Map<string, Promise<void>>>();

export interface SaveServiceOptions<T> {
    readonly key: string;
    readonly storage: SaveStorage;
    readonly codec: SaveCodec<T>;
    readonly migrate?: (value: T) => T;
    readonly contentVersion?: number;
    /** Each key is the source version. The step produces an encoded payload for the next version. */
    readonly migrations?: ReadonlyMap<number, (payload: string) => string>;
}

export class SaveService<T> {
    private readonly key: string;
    private readonly storage: SaveStorage;
    private readonly codec: SaveCodec<T>;
    private readonly migrate: SaveServiceOptions<T>['migrate'];
    private readonly contentVersion: number;
    private readonly migrations: NonNullable<SaveServiceOptions<T>['migrations']>;

    public constructor(options: SaveServiceOptions<T>) {
        this.key = options.key;
        this.storage = options.storage;
        this.codec = options.codec;
        this.migrate = options.migrate;
        this.contentVersion = options.contentVersion ?? 1;
        if (!isVersion(this.contentVersion)) {
            throw new RangeError('存档内容版本必须是正整数');
        }
        this.migrations = new Map(options.migrations);
    }

    public load(): Promise<OperationResult<T>> {
        return this.runOrdered(() => this.readCurrent());
    }

    private async readCurrent(): Promise<OperationResult<T>> {
        try {
            const raw = await this.storage.read(this.key);
            if (raw === null) {
                return fail(new DomainError('存档不存在', 'save-not-found'));
            }

            const envelope = decodeEnvelope(raw);
            if (isFailure(envelope)) {
                return envelope;
            }

            if (envelope.value.formatVersion !== CURRENT_FORMAT_VERSION) {
                return fail(new DomainError('不支持的存档格式版本', 'unsupported-save-format'));
            }

            if (checksum(envelope.value.payload) !== envelope.value.checksum) {
                return fail(new DomainError('存档校验和错误', 'save-checksum-error'));
            }

            const { contentVersion } = envelope.value;
            if (contentVersion > this.contentVersion) {
                return unsupportedContentVersion(contentVersion);
            }

            let payload = envelope.value.payload;
            for (let version = contentVersion; version < this.contentVersion; version += 1) {
                const migration = this.migrations.get(version);
                if (migration === undefined) {
                    return unsupportedContentVersion(version);
                }
                payload = migration(payload);
            }

            const decoded = this.codec.decode(payload);
            if (isFailure(decoded)) {
                return decoded;
            }

            return succeed(
                this.migrate === undefined ? decoded.value : this.migrate(decoded.value),
            );
        } catch (error: unknown) {
            return failureFrom(error, 'save-load-error');
        }
    }

    public save(value: T): Promise<OperationResult<void>> {
        return this.runOrdered(() => this.writeCurrent(value));
    }

    private async writeCurrent(value: T): Promise<OperationResult<void>> {
        try {
            const payload = this.codec.encode(value);
            const envelope: SaveEnvelope = {
                formatVersion: CURRENT_FORMAT_VERSION,
                contentVersion: this.contentVersion,
                checksum: checksum(payload),
                payload,
            };

            await this.storage.write(this.key, JSON.stringify(envelope));
            return succeed(undefined);
        } catch (error: unknown) {
            return failureFrom(error, 'save-write-error');
        }
    }

    public remove(): Promise<OperationResult<void>> {
        return this.runOrdered(() => this.removeCurrent());
    }

    private async removeCurrent(): Promise<OperationResult<void>> {
        try {
            await this.storage.remove(this.key);
            return succeed(undefined);
        } catch (error: unknown) {
            return failureFrom(error, 'save-remove-error');
        }
    }

    /** Serializes reads, writes and removals per storage instance and key in call order. */
    private runOrdered<R>(operation: () => Promise<R>): Promise<R> {
        const queue = this.getQueue();
        const key = this.key;
        const previous = queue.get(key) ?? Promise.resolve();
        const run = previous.then(operation, operation);
        const tail = run.then(
            () => undefined,
            () => undefined,
        );
        queue.set(key, tail);
        void tail.then(() => {
            if (queue.get(key) === tail) {
                queue.delete(key);
            }
        });
        return run;
    }

    private getQueue(): Map<string, Promise<void>> {
        const existing = keyQueues.get(this.storage);
        if (existing !== undefined) {
            return existing;
        }
        const created = new Map<string, Promise<void>>();
        keyQueues.set(this.storage, created);
        return created;
    }
}

function decodeEnvelope(raw: string): OperationResult<SaveEnvelope> {
    try {
        const parsed: unknown = JSON.parse(raw);
        if (!isRecord(parsed)) {
            return fail(new DomainError('存档信封不是对象', 'invalid-save-envelope'));
        }

        const { formatVersion, contentVersion, checksum, payload } = parsed;
        if (
            !isVersion(formatVersion) ||
            !isVersion(contentVersion) ||
            typeof checksum !== 'string' ||
            typeof payload !== 'string'
        ) {
            return fail(new DomainError('存档信封字段不完整', 'invalid-save-envelope'));
        }

        return succeed({
            formatVersion,
            contentVersion,
            checksum,
            payload,
        });
    } catch (error: unknown) {
        return failureFrom(error, 'save-envelope-error');
    }
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isVersion(value: unknown): value is number {
    return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

function unsupportedContentVersion(version: number): OperationResult<never> {
    return fail(
        new DomainError(`不支持的存档内容版本：${version}`, 'unsupported-save-content-version'),
    );
}

function checksum(value: string): string {
    let hash = 0x811c9dc5;
    for (let index = 0; index < value.length; index += 1) {
        hash ^= value.charCodeAt(index);
        hash = Math.imul(hash, 0x01000193);
    }

    return (hash >>> 0).toString(16).padStart(8, '0');
}

function failureFrom(error: unknown, code: string): OperationResult<never> {
    const message = error instanceof Error ? error.message : '未知错误';
    return fail(new DomainError(message, code));
}
