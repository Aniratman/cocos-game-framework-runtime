import type { UiRoute } from './UiRoute';

export class ModalStack {
    private readonly entries: UiRoute[] = [];

    public push(route: UiRoute): void {
        this.entries.push(route);
    }

    public pop(): UiRoute | null {
        return this.entries.pop() ?? null;
    }

    public has(key: string): boolean {
        return this.entries.some((route) => route.key === key);
    }

    public get top(): UiRoute | null {
        return this.entries[this.entries.length - 1] ?? null;
    }

    public get size(): number {
        return this.entries.length;
    }
}
