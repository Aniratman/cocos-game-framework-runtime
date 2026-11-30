import { DomainError } from '../contracts/DomainError';
import { fail, isFailure, succeed } from '../contracts/OperationResult';
import type { OperationResult } from '../contracts/OperationResult';

import type { SaveCodec } from './SaveCodec';
import type { SaveEnvelope } from './SaveEnvelope';
import type { SaveStorage } from './SaveStorage';

const CURRENT_FORMAT_VERSION = 1;

export interface SaveServiceOptions<T> {
    readonly key: string;
    readonly storage: SaveStorage;
    readonly codec: SaveCodec<T>;
    readonly migrate: (value: T) => T;
    readonly contentVersion?: number;
}

export class SaveService<T> {
    private readonly key: string;
    private readonly storage: SaveStorage;
    private readonly codec: SaveCodec<T>;
    private readonly migrate: (value: T) => T;
    private readonly contentVersion: number;

    public constructor(options: SaveServiceOptions<T>) {
        this.key = options.key;
        this.storage = options.storage;
        this.codec = options.codec;
        this.migrate = options.migrate;
        this.contentVersion = options.contentVersion ?? 1;
    }

    public async load(): Promise<OperationResult<T>> {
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

            const decoded = this.codec.decode(envelope.value.payload);
            if (isFailure(decoded)) {
                return decoded;
            }

            return succeed(this.migrate(decoded.value));
        } catch (error: unknown) {
            return failureFrom(error, 'save-load-error');
        }
    }

    public async save(value: T): Promise<OperationResult<void>> {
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

    public async remove(): Promise<OperationResult<void>> {
        try {
            await this.storage.remove(this.key);
            return succeed(undefined);
        } catch (error: unknown) {
            return failureFrom(error, 'save-remove-error');
        }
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
            typeof formatVersion !== 'number' ||
            typeof contentVersion !== 'number' ||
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
