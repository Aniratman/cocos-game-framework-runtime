import { DomainError } from '../../kernel/contracts/DomainError';

import type { AppLifecycleState } from './AppLifecycleState';
import { PauseToken } from './PauseToken';

export class AppLifecycleService {
    private currentState: AppLifecycleState = 'Boot';
    private readonly pauses = new Set<PauseToken>();

    public get state(): AppLifecycleState {
        return this.currentState;
    }

    public start(): void {
        if (this.currentState === 'Shutdown') {
            throw new DomainError('应用已关闭，不能重新启动', 'invalid-lifecycle-transition');
        }

        this.currentState = this.pauses.size > 0 ? 'Paused' : 'Running';
    }

    public acquirePause(reason: string): PauseToken {
        if (this.currentState === 'Shutdown') {
            throw new DomainError('应用已关闭，不能暂停', 'invalid-lifecycle-transition');
        }

        const token = new PauseToken(reason, () => {
            this.pauses.delete(token);
            this.refreshState();
        });
        this.pauses.add(token);
        if (this.currentState !== 'Background') {
            this.currentState = 'Paused';
        }

        return token;
    }

    public isPaused(): boolean {
        return this.currentState === 'Paused' || this.currentState === 'Background';
    }

    public enterBackground(): void {
        if (this.currentState === 'Shutdown') {
            return;
        }

        this.currentState = 'Background';
    }

    public enterForeground(): void {
        if (this.currentState !== 'Background') {
            return;
        }

        this.currentState = this.pauses.size > 0 ? 'Paused' : 'Running';
    }

    public shutdown(): void {
        this.pauses.clear();
        this.currentState = 'Shutdown';
    }

    private refreshState(): void {
        if (this.currentState === 'Background' || this.currentState === 'Shutdown') {
            return;
        }

        this.currentState = this.pauses.size > 0 ? 'Paused' : 'Running';
    }
}
