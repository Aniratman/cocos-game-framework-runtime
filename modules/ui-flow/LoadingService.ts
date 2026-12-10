import type { Disposable } from '../../kernel/contracts/Disposable';
import { DomainError } from '../../kernel/contracts/DomainError';
import { fail, succeed } from '../../kernel/contracts/OperationResult';
import type { OperationResult } from '../../kernel/contracts/OperationResult';

export type LoadingState = 'Loading' | 'Completed' | 'Failed' | 'Cancelled';

export interface LoadingError {
    readonly code: string;
    readonly message: string;
}

export interface LoadingSnapshot {
    readonly id: string;
    readonly routeKey: string;
    readonly progress: number;
    readonly state: LoadingState;
    readonly error?: LoadingError;
}

type LoadingListener = (snapshot: LoadingSnapshot | null) => void;

export class LoadingService {
    private current: LoadingSnapshot | null = null;
    private readonly listeners = new Set<LoadingListener>();

    public get snapshot(): LoadingSnapshot | null {
        return this.current;
    }

    public start(id: string, routeKey: string): OperationResult<void> {
        if (id.length === 0 || routeKey.length === 0) {
            return fail(
                new DomainError('Loading id and route are required', 'invalid-loading-start'),
            );
        }
        if (this.current?.state === 'Loading') {
            return fail(new DomainError('A loading operation is already active', 'loading-busy'));
        }

        this.set({
            id,
            routeKey,
            progress: 0,
            state: 'Loading',
        });
        return succeed(undefined);
    }

    public update(id: string, progress: number): OperationResult<void> {
        const active = this.requireActive(id);
        if (!active.ok) {
            return active;
        }
        if (!Number.isFinite(progress) || progress < 0 || progress > 1) {
            return fail(
                new DomainError('Loading progress must be between 0 and 1', 'invalid-progress'),
            );
        }

        this.set({
            ...active.value,
            progress,
        });
        return succeed(undefined);
    }

    public complete(id: string): OperationResult<void> {
        const active = this.requireActive(id);
        if (!active.ok) {
            return active;
        }
        this.set({
            ...active.value,
            progress: 1,
            state: 'Completed',
        });
        return succeed(undefined);
    }

    public fail(id: string, code: string, message: string): OperationResult<void> {
        const active = this.requireActive(id);
        if (!active.ok) {
            return active;
        }
        this.set({
            ...active.value,
            state: 'Failed',
            error: {
                code,
                message,
            },
        });
        return succeed(undefined);
    }

    public cancel(id: string): OperationResult<void> {
        const active = this.requireActive(id);
        if (!active.ok) {
            return active;
        }
        this.set({
            ...active.value,
            state: 'Cancelled',
        });
        return succeed(undefined);
    }

    public observe(listener: LoadingListener): Disposable {
        this.listeners.add(listener);
        return {
            dispose: () => {
                this.listeners.delete(listener);
            },
        };
    }

    public dispose(): void {
        this.listeners.clear();
        this.current = null;
    }

    private requireActive(id: string): OperationResult<LoadingSnapshot> {
        if (this.current === null || this.current.id !== id || this.current.state !== 'Loading') {
            return fail(
                new DomainError(`Loading operation is not active: ${id}`, 'inactive-loading'),
            );
        }
        return succeed(this.current);
    }

    private set(snapshot: LoadingSnapshot): void {
        this.current = snapshot;
        for (const listener of this.listeners) {
            listener(snapshot);
        }
    }
}
