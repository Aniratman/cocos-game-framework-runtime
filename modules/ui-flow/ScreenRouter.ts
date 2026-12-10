export class ScreenRouter {
    private queue: Promise<void> = Promise.resolve();

    public enqueue<T>(operation: () => Promise<T>): Promise<T> {
        const next = this.queue.then(operation, operation);
        this.queue = next.then(
            () => undefined,
            () => undefined,
        );
        return next;
    }
}
