import type { Disposable } from '../../kernel/contracts/Disposable';

import type { RedDotService } from './RedDotService';
import type { RedDotState } from './RedDotState';

export class RedDotBinding {
    public constructor(
        private readonly service: RedDotService,
        private readonly id: string,
    ) {}

    public get(): RedDotState | null {
        return this.service.get(this.id);
    }

    public markRead(): void {
        this.service.markRead(this.id);
    }

    public observe(listener: () => void): Disposable {
        return this.service.observe(this.id, listener);
    }
}
