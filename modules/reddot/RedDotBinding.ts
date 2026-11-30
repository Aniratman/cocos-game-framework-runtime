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
}
