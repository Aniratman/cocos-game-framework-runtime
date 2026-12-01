import type { Disposable } from '../contracts/Disposable';
import type { Tickable } from '../contracts/Tickable';

import { FixedStepClock } from './FixedStepClock';
import type { FixedStepClockOptions } from './FixedStepClock';

export interface FixedStepSchedulerOptions extends FixedStepClockOptions {
    readonly afterStep?: () => void;
}

export class FixedStepScheduler {
    private readonly clock: FixedStepClock;
    private readonly stepSeconds: number;
    private readonly afterStep: (() => void) | null;
    private readonly tickables = new Set<Tickable>();

    public constructor(options: FixedStepSchedulerOptions) {
        this.clock = new FixedStepClock(options);
        this.stepSeconds = options.stepSeconds;
        this.afterStep = options.afterStep ?? null;
    }

    public schedule(tickable: Tickable): Disposable {
        this.tickables.add(tickable);
        return {
            dispose: () => {
                this.tickables.delete(tickable);
            },
        };
    }

    public advance(deltaSeconds: number): number {
        const steps = this.clock.advance(deltaSeconds);
        for (let step = 0; step < steps; step += 1) {
            for (const tickable of this.tickables) {
                tickable.tick(this.stepSeconds);
            }
            this.afterStep?.();
        }
        return steps;
    }

    public clear(): void {
        this.tickables.clear();
        this.clock.reset();
    }
}
