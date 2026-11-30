import { DomainError } from '../../kernel/contracts/DomainError';

import type { AssetCode } from './AssetCode';
import type { AssetCodeCodec } from './AssetCodeCodec';
import type { AssetKey } from './AssetKey';

export interface AssetDefinition {
    readonly key: AssetKey;
    readonly code: AssetCode;
    readonly domain: number;
    readonly kind: number;
    readonly stackable: boolean;
}

export class AssetDefinitionRegistry {
    private readonly byCode = new Map<AssetCode, AssetDefinition>();
    private readonly byKey = new Map<AssetKey, AssetDefinition>();
    private readonly byKind = new Map<number, AssetDefinition[]>();

    public constructor(
        definitions: readonly AssetDefinition[],
        private readonly codec: AssetCodeCodec,
    ) {
        for (const definition of definitions) {
            const key = definition.key.trim();
            if (key.length === 0) {
                throw new DomainError('资产 Key 不能为空', 'invalid-asset-key');
            }

            if (this.byCode.has(definition.code)) {
                throw new DomainError('资产编号重复', 'duplicate-asset-code');
            }

            if (this.byKey.has(key)) {
                throw new DomainError('资产 Key 重复', 'duplicate-asset-key');
            }

            const parts = this.codec.unpack(definition.code);
            if (parts.domain !== definition.domain || parts.kind !== definition.kind) {
                throw new DomainError(
                    '资产定义与编号位域不一致',
                    'asset-code-classification-mismatch',
                );
            }

            const stored = Object.freeze({ ...definition, key });
            this.byCode.set(stored.code, stored);
            this.byKey.set(stored.key, stored);
            const kindEntries = this.byKind.get(stored.kind) ?? [];
            kindEntries.push(stored);
            this.byKind.set(stored.kind, kindEntries);
        }
    }

    public getByCode(code: AssetCode): AssetDefinition | undefined {
        return this.byCode.get(code);
    }

    public getByKey(key: AssetKey): AssetDefinition | undefined {
        return this.byKey.get(key);
    }

    public getByKind(kind: number): readonly AssetDefinition[] {
        return this.byKind.get(kind) ?? [];
    }
}
