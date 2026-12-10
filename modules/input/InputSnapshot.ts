export interface InputVector {
    readonly x: number;
    readonly y: number;
}

export type InputActionValue = number | boolean | InputVector;

export class InputSnapshot {
    public readonly actions: ReadonlyMap<string, InputActionValue>;

    public constructor(actions: ReadonlyMap<string, InputActionValue>) {
        this.actions = actions;
    }

    public get<T extends InputActionValue>(name: string, fallback: T): T {
        return (this.actions.get(name) as T | undefined) ?? fallback;
    }
}
