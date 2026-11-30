import { DomainError } from '../../kernel/contracts/DomainError';

export interface AssetContainerPolicy {
    readonly key: string;
    readonly capacity: number;
    readonly allowStackable: boolean;
    readonly allowUnique: boolean;
}

export class AssetPolicyRegistry {
    private readonly policies = new Map<string, AssetContainerPolicy>();

    public constructor(policies: readonly AssetContainerPolicy[]) {
        for (const policy of policies) {
            if (this.policies.has(policy.key)) {
                throw new DomainError('资产容器策略重复', 'duplicate-asset-policy');
            }

            if (!Number.isInteger(policy.capacity) || policy.capacity < 0) {
                throw new DomainError('资产容器容量必须为非负整数', 'invalid-asset-capacity');
            }

            this.policies.set(policy.key, Object.freeze({ ...policy }));
        }
    }

    public get(key: string): AssetContainerPolicy {
        const policy = this.policies.get(key);
        if (policy === undefined) {
            throw new DomainError(`资产容器策略不存在：${key}`, 'missing-asset-policy');
        }

        return policy;
    }
}
