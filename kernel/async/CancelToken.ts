import type { Disposable } from '../contracts/Disposable';
import { DomainError } from '../contracts/DomainError';

type CancelListener = (reason: string) => void;

export class CancelToken {
    private readonly listeners = new Set<CancelListener>();
    private cancellationReason: string | null = null;

    public get isCancelled(): boolean {
        return this.cancellationReason !== null;
    }

    public get reason(): string | null {
        return this.cancellationReason;
    }

    public onCancel(listener: CancelListener): Disposable {
        if (this.cancellationReason !== null) {
            listener(this.cancellationReason);
            return {
                dispose: () => undefined,
            };
        }

        this.listeners.add(listener);

        return {
            dispose: () => {
                this.listeners.delete(listener);
            },
        };
    }

    public throwIfCancelled(): void {
        if (this.cancellationReason !== null) {
            throw new DomainError(`操作已取消：${this.cancellationReason}`, 'operation-cancelled');
        }
    }

    public cancel(reason: string): void {
        if (this.cancellationReason !== null) {
            return;
        }

        this.cancellationReason = reason;
        const listeners = Array.from(this.listeners);
        this.listeners.clear();

        for (const listener of listeners) {
            listener(reason);
        }
    }
}

export class CancelSource {
    public readonly token = new CancelToken();

    public cancel(reason = 'cancelled'): void {
        this.token.cancel(reason);
    }
}
