import type { Disposable } from '../../kernel/contracts/Disposable';

import { InputContextStack } from './InputContextStack';
import type { InputContextEntry } from './InputContextStack';
import { InputSnapshot } from './InputSnapshot';
import type { InputActionValue, InputVector } from './InputSnapshot';

interface InputBlockToken extends Disposable {
    readonly reason: string;
}

export class InputService {
    private readonly contexts = new InputContextStack();
    private readonly pending = new Map<string, InputActionValue>();
    private readonly blocks = new Set<InputBlockToken>();
    private snapshot = new InputSnapshot(new Map());
    private dirty = true;

    public pushContext(name: string, priority = 0, exclusive = true): Disposable {
        const entry = this.contexts.push(name, priority, exclusive, () => {
            this.dirty = true;
        });
        this.dirty = true;
        return entry.handle;
    }

    public acquireBlock(reason: string): Disposable {
        const token: InputBlockToken = {
            reason,
            dispose: () => {
                if (this.blocks.delete(token)) {
                    this.dirty = true;
                }
            },
        };
        this.blocks.add(token);
        this.dirty = true;
        return token;
    }

    public setActionValue(name: string, value: InputActionValue): void {
        this.pending.set(name, value);
        this.dirty = true;
    }

    public getSnapshot(): InputSnapshot {
        if (this.dirty) {
            this.snapshot = new InputSnapshot(this.buildActions());
            this.dirty = false;
        }

        return this.snapshot;
    }

    public isBlocked(name: string): boolean {
        if (this.blocks.size > 0) {
            return true;
        }

        const target = this.contexts.find(name);
        if (target === null) {
            return false;
        }

        return this.contexts.active.some(
            (entry: InputContextEntry) =>
                entry.exclusive && entry.priority > target.priority && entry !== target,
        );
    }

    private buildActions(): Map<string, InputActionValue> {
        const actions = new Map<string, InputActionValue>();
        for (const [name, value] of this.pending) {
            if (name.endsWith('.x') || name.endsWith('.y')) {
                continue;
            }
            actions.set(name, value);
        }

        const vectorNames = new Set(
            Array.from(this.pending.keys())
                .filter((name) => name.endsWith('.x') || name.endsWith('.y'))
                .map((name) => name.slice(0, -2)),
        );

        for (const name of vectorNames) {
            const x = this.pending.get(`${name}.x`);
            const y = this.pending.get(`${name}.y`);
            const vector: InputVector = {
                x: typeof x === 'number' ? x : 0,
                y: typeof y === 'number' ? y : 0,
            };
            actions.set(name, vector);
        }

        if (this.isTopExclusiveBlocking()) {
            for (const [name, value] of actions) {
                if (typeof value === 'object') {
                    actions.set(name, {
                        x: 0,
                        y: 0,
                    });
                } else if (typeof value === 'number') {
                    actions.set(name, 0);
                } else {
                    actions.set(name, false);
                }
            }
        }

        return actions;
    }

    private isTopExclusiveBlocking(): boolean {
        const top = this.contexts.top;
        return top !== null && top.exclusive && this.contexts.active.length > 1;
    }
}
