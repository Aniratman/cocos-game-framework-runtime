import { DomainError } from '../../kernel/contracts/DomainError';
import { fail, succeed } from '../../kernel/contracts/OperationResult';
import type { OperationResult } from '../../kernel/contracts/OperationResult';

import type { UserAssetSnapshot } from './AssetContainerService';

const BASE64URL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const BASE64URL_LOOKUP = new Map(
    Array.from(BASE64URL_ALPHABET).map((character, index) => [character, index] as const),
);

export class AssetSaveCodec {
    public encode(snapshot: UserAssetSnapshot): string {
        return bytesToBase64Url(new TextEncoder().encode(JSON.stringify(snapshot)));
    }

    public decode(value: string): OperationResult<UserAssetSnapshot> {
        try {
            const parsed: unknown = JSON.parse(new TextDecoder().decode(base64UrlToBytes(value)));
            if (!isSnapshot(parsed)) {
                return fail(new DomainError('资产存档结构非法', 'invalid-asset-save'));
            }

            return succeed(parsed);
        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : '未知错误';
            return fail(new DomainError(message, 'asset-save-decode-error'));
        }
    }
}

function isSnapshot(value: unknown): value is UserAssetSnapshot {
    if (value === null || typeof value !== 'object') {
        return false;
    }

    const record = value as Record<string, unknown>;
    return Array.isArray(record.containers) && Array.isArray(record.instances);
}

function bytesToBase64Url(bytes: Uint8Array): string {
    let output = '';
    for (let index = 0; index < bytes.length; index += 3) {
        const first = bytes[index] ?? 0;
        const second = bytes[index + 1] ?? 0;
        const third = bytes[index + 2] ?? 0;
        const chunk = (first << 16) | (second << 8) | third;
        output += BASE64URL_ALPHABET[(chunk >>> 18) & 0x3f];
        output += BASE64URL_ALPHABET[(chunk >>> 12) & 0x3f];
        output += index + 1 < bytes.length ? BASE64URL_ALPHABET[(chunk >>> 6) & 0x3f] : '';
        output += index + 2 < bytes.length ? BASE64URL_ALPHABET[chunk & 0x3f] : '';
    }
    return output;
}

function base64UrlToBytes(value: string): Uint8Array {
    const bytes: number[] = [];
    let buffer = 0;
    let bits = 0;

    for (const character of value) {
        const digit = BASE64URL_LOOKUP.get(character);
        if (digit === undefined) {
            throw new DomainError('非法 Base64URL 字符', 'invalid-base64url');
        }

        buffer = (buffer << 6) | digit;
        bits += 6;
        if (bits >= 8) {
            bits -= 8;
            bytes.push((buffer >>> bits) & 0xff);
        }
    }

    return new Uint8Array(bytes);
}
