import type { UiRoute } from './UiRoute';

export class ModalStack<T extends Pick<UiRoute, 'key'> = UiRoute> {
    private readonly entries: T[] = [];

    public push(route: T): void {
        this.entries.push(route);
    }

    public pop(): T | null {
        return this.entries.pop() ?? null;
    }

    public has(key: string): boolean {
        return this.entries.some((route) => route.key === key);
    }

    public get top(): T | null {
        return this.entries[this.entries.length - 1] ?? null;
    }

    public get size(): number {
        return this.entries.length;
    }
}
