import { DomainError } from '../contracts/DomainError';
import { fail, succeed } from '../contracts/OperationResult';
import type { OperationResult } from '../contracts/OperationResult';

export interface SaveCodec<T> {
    encode(value: T): string;
    decode(value: string): OperationResult<T>;
}

export class JsonSaveCodec<T> implements SaveCodec<T> {
    public encode(value: T): string {
        return JSON.stringify(value);
    }

    public decode(value: string): OperationResult<T> {
        try {
            const parsed: unknown = JSON.parse(value);
            if (parsed === null || typeof parsed !== 'object') {
                return fail(new DomainError('存档 Payload 必须是对象', 'invalid-save-payload'));
            }

            return succeed(parsed as T);
        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : '未知错误';
            return fail(new DomainError(`存档 Payload 解析失败：${message}`, 'save-payload-error'));
        }
    }
}
