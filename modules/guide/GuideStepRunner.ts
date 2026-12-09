import type { CancelToken } from '../../kernel/async';

import type { GuidePresenter } from './GuidePresenter';

export class GuideStepRunner {
    private index = 0;

    public constructor(
        private readonly steps: readonly string[],
        private readonly presenter?: GuidePresenter,
    ) {}

    public get currentStep(): string | null {
        return this.steps[this.index] ?? null;
    }

    public get completed(): boolean {
        return this.index >= this.steps.length;
    }

    public async start(token: CancelToken): Promise<void> {
        this.index = 0;
        const step = this.currentStep;
        if (step !== null) {
            await this.presenter?.showStep(step, token);
        }
    }

    public async advance(stepId: string, token: CancelToken): Promise<boolean> {
        if (this.currentStep !== stepId) {
            return false;
        }

        await this.presenter?.hideStep(stepId, token);
        token.throwIfCancelled();
        this.index += 1;
        const next = this.currentStep;
        if (next !== null) {
            await this.presenter?.showStep(next, token);
        }
        return true;
    }

    public async skip(token: CancelToken): Promise<void> {
        const current = this.currentStep;
        if (current !== null) {
            await this.presenter?.hideStep(current, token);
        }
        token.throwIfCancelled();
        this.index = this.steps.length;
    }
}
