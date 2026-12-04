import type { Disposable } from '../../kernel/contracts/Disposable';
import type { InputService } from '../input';

import type { GuidePresenter } from './GuidePresenter';
import { GuideStepRunner } from './GuideStepRunner';

export interface GuideServiceOptions {
    readonly steps: readonly string[];
    readonly input: InputService;
    readonly presenter?: GuidePresenter;
    readonly shouldBlockGameplay?: (stepId: string) => boolean;
}

export class GuideService {
    private readonly runner: GuideStepRunner;
    private blockToken: Disposable | null = null;
    private active = false;
    private completed = false;

    public constructor(private readonly options: GuideServiceOptions) {
        this.runner = new GuideStepRunner(options.steps, options.presenter);
    }

    public async start(): Promise<void> {
        this.releaseBlock();
        this.active = true;
        this.completed = false;
        const startup = this.runner.start();
        if (this.runner.completed) {
            this.complete();
        } else {
            this.syncInputBlock();
        }
        try {
            await startup;
        } catch (error: unknown) {
            this.active = false;
            this.releaseBlock();
            throw error;
        }
    }

    public async advance(stepId: string): Promise<boolean> {
        if (!this.active) {
            return false;
        }

        const advanced = await this.runner.advance(stepId);
        if (advanced && this.runner.completed) {
            this.complete();
        } else if (advanced) {
            this.syncInputBlock();
        }
        return advanced;
    }

    public async skip(): Promise<void> {
        if (!this.active) {
            return;
        }

        await this.runner.skip();
        this.complete();
    }

    public async replay(): Promise<void> {
        await this.start();
    }

    public isGameplayBlocked(): boolean {
        return this.blockToken !== null;
    }

    public isCompleted(): boolean {
        return this.completed;
    }

    public get currentStep(): string | null {
        return this.active ? this.runner.currentStep : null;
    }

    public async dispose(): Promise<void> {
        this.releaseBlock();
        this.active = false;
    }

    private complete(): void {
        this.active = false;
        this.completed = true;
        this.releaseBlock();
    }

    private releaseBlock(): void {
        this.blockToken?.dispose();
        this.blockToken = null;
    }

    private syncInputBlock(): void {
        const step = this.runner.currentStep;
        const shouldBlock = step !== null && (this.options.shouldBlockGameplay?.(step) ?? true);
        if (shouldBlock && this.blockToken === null) {
            this.blockToken = this.options.input.acquireBlock('guide');
        } else if (!shouldBlock) {
            this.blockToken?.dispose();
            this.blockToken = null;
        }
    }
}
