import type { Disposable } from '../../kernel/contracts/Disposable';

export interface InputContextEntry {
    readonly name: string;
    readonly priority: number;
    readonly exclusive: boolean;
    readonly handle: Disposable;
}

export class InputContextStack {
    private readonly entries: InputContextEntry[] = [];
    private sequence = 0;

    public push(
        name: string,
        priority: number,
        exclusive: boolean,
        onRelease: (name: string) => void,
    ): InputContextEntry {
        this.sequence += 1;
        const entry: InputContextEntry = {
            name,
            priority,
            exclusive,
            handle: {
                dispose: () => {
                    const index = this.entries.indexOf(entry);
                    if (index >= 0) {
                        this.entries.splice(index, 1);
                        onRelease(name);
                    }
                },
            },
        };
        this.entries.push(entry);
        this.entries.sort((left, right) => {
            if (left.priority !== right.priority) {
                return right.priority - left.priority;
            }

            return 0;
        });
        return entry;
    }

    public get active(): readonly InputContextEntry[] {
        return this.entries;
    }

    public get top(): InputContextEntry | null {
        return this.entries[0] ?? null;
    }

    public find(name: string): InputContextEntry | null {
        return this.entries.find((entry) => entry.name === name) ?? null;
    }
}
