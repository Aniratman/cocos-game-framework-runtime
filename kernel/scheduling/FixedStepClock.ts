import { DomainError } from '../contracts/DomainError';

const NANOSECONDS_PER_SECOND = 1_000_000_000;

export interface FixedStepClockOptions {
    readonly stepSeconds: number;
    readonly maxCatchUpSteps: number;
}

export class FixedStepClock {
    private readonly stepNanoseconds: number;
    private readonly maxCatchUpSteps: number;
    private accumulator = 0;

    public constructor(options: FixedStepClockOptions) {
        if (!Number.isFinite(options.stepSeconds) || options.stepSeconds <= 0) {
            throw new DomainError('逻辑步长必须大于零', 'invalid-step-seconds');
        }

        if (!Number.isInteger(options.maxCatchUpSteps) || options.maxCatchUpSteps < 1) {
            throw new DomainError('最大追赶步数必须为正整数', 'invalid-max-catch-up-steps');
        }

        this.stepNanoseconds = Math.round(options.stepSeconds * NANOSECONDS_PER_SECOND);
        this.maxCatchUpSteps = options.maxCatchUpSteps;
    }

    public advance(deltaSeconds: number): number {
        if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) {
            return 0;
        }

        const deltaNanoseconds = Math.round(deltaSeconds * NANOSECONDS_PER_SECOND);
        const total = this.accumulator + deltaNanoseconds;
        const requestedSteps = Math.floor(total / this.stepNanoseconds);
        const steps = Math.min(requestedSteps, this.maxCatchUpSteps);

        if (requestedSteps > this.maxCatchUpSteps) {
            this.accumulator = total % this.stepNanoseconds;
        } else {
            this.accumulator = total - steps * this.stepNanoseconds;
        }

        return steps;
    }

    public reset(): void {
        this.accumulator = 0;
    }
}
