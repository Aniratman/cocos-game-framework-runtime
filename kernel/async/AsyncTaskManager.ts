import { DomainError } from '../contracts/DomainError';

import { CancelSource } from './CancelToken';
import type { CancelToken } from './CancelToken';

export interface AsyncTask<T> {
    readonly promise: Promise<T>;
    cancel(reason?: string): void;
}

export interface AsyncTaskOptions<T> {
    /** Receives a result that resolves after cancellation so the caller can release it. */
    readonly onLateResult?: (value: T) => void;
}

type CancelTask = (reason: string) => void;

export class AsyncTaskManager {
    private readonly pending = new Set<CancelTask>();

    public start<T>(
        operation: (token: CancelToken) => PromiseLike<T>,
        options: AsyncTaskOptions<T> = {},
    ): AsyncTask<T> {
        const source = new CancelSource();
        const cancel = (reason = 'cancelled'): void => {
            if (this.pending.has(cancel)) {
                source.cancel(reason);
            }
        };

        this.pending.add(cancel);
        const promise = new Promise<T>((resolve, reject) => {
            const subscription = source.token.onCancel((reason) => {
                this.pending.delete(cancel);
                reject(new DomainError(reason, 'operation-cancelled'));
            });

            const finish = (): boolean => {
                subscription.dispose();
                return this.pending.delete(cancel);
            };

            void Promise.resolve()
                .then(() => {
                    source.token.throwIfCancelled();
                    return operation(source.token);
                })
                .then(
                    (value) => {
                        if (finish()) {
                            resolve(value);
                            return;
                        }
                        if (options.onLateResult !== undefined) {
                            try {
                                options.onLateResult(value);
                            } catch {
                                // Cleanup failures must not surface through a cancelled task.
                            }
                        }
                    },
                    (error: unknown) => {
                        if (finish()) {
                            reject(error);
                        }
                    },
                );
        });

        return { promise, cancel };
    }

    public cancelAll(reason = 'cancelled'): void {
        const failures: unknown[] = [];
        for (const cancel of Array.from(this.pending)) {
            try {
                cancel(reason);
            } catch (error: unknown) {
                failures.push(error);
            }
        }

        if (failures.length > 0) {
            throw new AggregateError(failures, 'Async task cancellation callbacks failed');
        }
    }
}
