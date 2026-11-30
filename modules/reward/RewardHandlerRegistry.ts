import { DomainError } from '../../kernel/contracts/DomainError';

import type { RewardHandler } from './RewardHandler';

export class RewardHandlerRegistry {
    private readonly handlers = new Map<string, RewardHandler>();

    public constructor(handlers: readonly RewardHandler[]) {
        for (const handler of handlers) {
            if (this.handlers.has(handler.kind)) {
                throw new DomainError(
                    `奖励处理器重复：${handler.kind}`,
                    'duplicate-reward-handler',
                );
            }

            this.handlers.set(handler.kind, handler);
        }
    }

    public get(kind: string): RewardHandler | undefined {
        return this.handlers.get(kind);
    }
}
