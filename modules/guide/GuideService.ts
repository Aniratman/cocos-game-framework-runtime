import { AsyncTaskManager } from '../../kernel/async';
import type { CancelToken } from '../../kernel/async';
import type { Disposable } from '../../kernel/contracts/Disposable';
import { DomainError } from '../../kernel/contracts/DomainError';
import type { InputService } from '../input';

import type { GuidePresenter } from './GuidePresenter';
import { GuideStepRunner } from './GuideStepRunner';

const GUIDE_DISPOSED = 'guide-disposed';

export interface GuideServiceOptions {
    readonly steps: readonly string[];
    readonly input: InputService;
    readonly presenter?: GuidePresenter;
    readonly allowedActions?: (stepId: string) => readonly string[];
    readonly shouldBlockGameplay?: (stepId: string) => boolean;
}

export class GuideService {
    private readonly runner: GuideStepRunner;
    private blockToken: Disposable | null = null;
    private active = false;
    private completed = false;
    private pending = Promise.resolve();
    private readonly tasks = new AsyncTaskManager();

    public constructor(private readonly options: GuideServiceOptions) {
        this.runner = new GuideStepRunner(options.steps, options.presenter);
    }

    public start(): Promise<void> {
        return this.enqueue((token) => this.startGuide(token), undefined);
    }

    private async startGuide(token: CancelToken): Promise<void> {
        this.releaseBlock();
        this.active = true;
        this.completed = false;
        const startup = this.runner.start(token);
        if (this.runner.completed) {
            this.complete();
        } else {
            this.syncInputBlock();
        }
        try {
            await startup;
        } catch (error: unknown) {
            if (!token.isCancelled) {
                this.active = false;
                this.releaseBlock();
            }
            throw error;
        }
    }

    public advance(stepId: string): Promise<boolean> {
        return this.enqueue((token) => this.advanceStep(stepId, token), false);
    }

    private async advanceStep(stepId: string, token: CancelToken): Promise<boolean> {
        if (!this.active) {
            return false;
        }

        const advanced = await this.runner.advance(stepId, token);
        token.throwIfCancelled();
        if (advanced && this.runner.completed) {
            this.complete();
        } else if (advanced) {
            this.syncInputBlock();
        }
        return advanced;
    }

    public skip(): Promise<void> {
        return this.enqueue((token) => this.skipGuide(token), undefined);
    }

    private async skipGuide(token: CancelToken): Promise<void> {
        if (!this.active) {
            return;
        }

        await this.runner.skip(token);
        token.throwIfCancelled();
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
        this.pending = Promise.resolve();
        this.tasks.cancelAll(GUIDE_DISPOSED);
    }

    private enqueue<T>(operation: (token: CancelToken) => Promise<T>, cancelled: T): Promise<T> {
        const previous = this.pending;
        const next = this.tasks
            .start(async (token) => {
                await previous;
                token.throwIfCancelled();
                return operation(token);
            })
            .promise.catch((error: unknown) => {
                if (
                    error instanceof DomainError &&
                    error.code === 'operation-cancelled' &&
                    error.message === GUIDE_DISPOSED
                ) {
                    return cancelled;
                }
                throw error;
            });
        this.pending = next.then(
            () => undefined,
            () => undefined,
        );
        return next;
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
        this.releaseBlock();
        if (step !== null && (this.options.shouldBlockGameplay?.(step) ?? true)) {
            this.blockToken = this.options.input.acquireBlock(
                'guide',
                this.options.allowedActions?.(step),
            );
        }
    }
}
