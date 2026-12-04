import type { Disposable } from '../contracts/Disposable';
import { DomainError } from '../contracts/DomainError';

type EventMap = Record<string, object>;
type UnknownHandler = (payload: unknown) => void;

interface ListenerRecord {
    readonly handler: UnknownHandler;
    readonly priority: number;
    readonly order: number;
    active: boolean;
}

interface QueuedEvent<Name> {
    readonly name: Name;
    readonly payload: unknown;
}

export class EventBus<Events extends EventMap> {
    private readonly listeners = new Map<keyof Events, ListenerRecord[]>();
    private readonly emitting = new Set<keyof Events>();
    private readonly queued: QueuedEvent<keyof Events>[] = [];
    private flushing = false;
    private order = 0;

    public on<EventName extends keyof Events>(
        name: EventName,
        handler: (payload: Events[EventName]) => void,
        priority = 0,
    ): Disposable {
        const record: ListenerRecord = {
            handler: (payload: unknown) => {
                handler(payload as Events[EventName]);
            },
            priority,
            order: this.order,
            active: true,
        };

        this.order += 1;
        const records = this.listeners.get(name) ?? [];
        records.push(record);
        records.sort((left, right) => {
            if (left.priority !== right.priority) {
                return right.priority - left.priority;
            }

            return left.order - right.order;
        });
        this.listeners.set(name, records);

        return {
            dispose: () => {
                record.active = false;
            },
        };
    }

    public emit<EventName extends keyof Events>(name: EventName, payload: Events[EventName]): void {
        this.dispatch(name, payload);
    }

    public queue<EventName extends keyof Events>(
        name: EventName,
        payload: Events[EventName],
    ): void {
        this.queued.push({
            name,
            payload,
        });
    }

    public flush(): void {
        if (this.flushing || this.queued.length === 0) {
            return;
        }

        const batchSize = this.queued.length;
        let consumed = 0;
        this.flushing = true;
        try {
            for (const event of this.queued) {
                if (consumed === batchSize) {
                    break;
                }

                consumed += 1;
                this.dispatch(event.name, event.payload);
            }
        } finally {
            this.queued.splice(0, consumed);
            this.flushing = false;
        }
    }

    private dispatch(name: keyof Events, payload: unknown): void {
        if (this.emitting.has(name)) {
            throw new DomainError(`事件派发发生递归：${String(name)}`, 'event-recursion');
        }

        this.emitting.add(name);
        try {
            const records = this.listeners.get(name);
            if (records === undefined) {
                return;
            }

            for (const record of records) {
                if (record.active) {
                    record.handler(payload);
                }
            }

            this.compact(name);
        } finally {
            this.emitting.delete(name);
        }
    }

    private compact(name: keyof Events): void {
        const records = this.listeners.get(name);
        if (records === undefined) {
            return;
        }

        const active = records.filter((record) => record.active);
        if (active.length === 0) {
            this.listeners.delete(name);
            return;
        }

        this.listeners.set(name, active);
    }
}
