import type { Disposable } from '../../kernel/contracts/Disposable';
import { DomainError } from '../../kernel/contracts/DomainError';
import { fail, succeed } from '../../kernel/contracts/OperationResult';
import type { OperationResult } from '../../kernel/contracts/OperationResult';

import { RedDotGraph } from './RedDotGraph';
import type { RedDotDefinition, RedDotState } from './RedDotState';

type RedDotListener = () => void;

export interface RedDotServiceOptions {
    readonly evaluate?: (conditionKey: string) => boolean;
}

export interface RedDotSnapshot {
    readonly version: 1;
    readonly unread: readonly string[];
    readonly conditions: readonly string[];
}

export class RedDotService {
    private readonly graph: RedDotGraph;
    private readonly counts = new Map<string, number>();
    private readonly conditionCounts = new Map<string, number>();
    private readonly unread = new Set<string>();
    private readonly conditions = new Map<string, boolean>();
    private readonly listeners = new Map<string, Set<RedDotListener>>();
    private readonly changeListeners = new Set<RedDotListener>();

    public constructor(
        definitions: readonly RedDotDefinition[],
        private readonly options: RedDotServiceOptions = {},
    ) {
        this.graph = new RedDotGraph(definitions);
    }

    public setCount(id: string, count: number): void {
        this.requireNode(id);
        const normalized = Math.max(0, Math.floor(count));
        const previous = this.counts.get(id) ?? 0;
        this.counts.set(id, normalized);
        if (normalized > previous) {
            this.unread.add(id);
        }
        this.notifyAffected(id);
        this.notifyChanged();
    }

    public get(id: string): RedDotState | null {
        const node = this.graph.get(id);
        if (node === undefined) {
            return null;
        }

        const ownCount = Math.max(this.counts.get(id) ?? 0, this.conditionCounts.get(id) ?? 0);
        const childStates = this.graph.getChildren(id).flatMap((child) => {
            const state = this.get(child);
            return state === null ? [] : [state];
        });
        const childCount = aggregate(
            node.aggregation,
            childStates.map((state) => state.count),
        );
        const count =
            node.aggregation === 'sum' ? ownCount + childCount : Math.max(ownCount, childCount);
        const conditionVisible = this.conditions.get(id) ?? false;
        const visible =
            conditionVisible ||
            (node.visibleByDefault ?? false) ||
            ownCount > 0 ||
            childStates.some((state) => state.visible);

        return {
            mode: node.mode,
            count,
            isNew: this.unread.has(id) || childStates.some((state) => state.isNew),
            visible,
            priority: node.priority ?? 0,
        };
    }

    public refresh(): void {
        let changed = false;
        for (const node of this.graph.all()) {
            if (node.conditionKey === undefined || node.conditionKey.length === 0) {
                continue;
            }

            const previous = this.conditions.get(node.id) ?? false;
            const next = this.options.evaluate?.(node.conditionKey) ?? false;
            this.conditions.set(node.id, next);
            this.conditionCounts.set(node.id, next ? 1 : 0);
            if (next && !previous) {
                this.unread.add(node.id);
            }
            changed ||= previous !== next;
        }

        if (changed) {
            this.notifyAll();
            this.notifyChanged();
        }
    }

    public markRead(id: string): void {
        this.requireNode(id);
        const affected = new Set<string>();
        this.clearUnread(id, affected);
        this.notifyIds(affected);
        this.notifyChanged();
    }

    public observe(id: string, listener: RedDotListener): Disposable {
        this.requireNode(id);
        const listeners = this.listeners.get(id) ?? new Set<RedDotListener>();
        listeners.add(listener);
        this.listeners.set(id, listeners);
        return {
            dispose: () => {
                listeners.delete(listener);
            },
        };
    }

    public observeChanges(listener: RedDotListener): Disposable {
        this.changeListeners.add(listener);
        return {
            dispose: () => {
                this.changeListeners.delete(listener);
            },
        };
    }

    public exportSnapshot(): RedDotSnapshot {
        return {
            version: 1,
            unread: Array.from(this.unread),
            conditions: Array.from(this.conditions)
                .filter(([, visible]) => visible)
                .map(([id]) => id),
        };
    }

    public restoreSnapshot(snapshot: RedDotSnapshot): OperationResult<void> {
        if (!isSnapshot(snapshot)) {
            return fail(new DomainError('Invalid red-dot snapshot', 'invalid-red-dot-snapshot'));
        }

        this.unread.clear();
        this.conditions.clear();
        for (const id of snapshot.unread) {
            if (this.graph.get(id) !== undefined) {
                this.unread.add(id);
            }
        }
        for (const id of snapshot.conditions) {
            if (this.graph.get(id) !== undefined) {
                this.conditions.set(id, true);
                this.conditionCounts.set(id, 1);
            }
        }
        for (const node of this.graph.all()) {
            this.notifyAffected(node.id);
        }
        return succeed(undefined);
    }

    private requireNode(id: string): RedDotDefinition {
        const node = this.graph.get(id);
        if (node === undefined) {
            throw new DomainError(`Red-dot node does not exist: ${id}`, 'missing-red-dot');
        }
        return node;
    }

    private notifyAffected(id: string): void {
        const visited = new Set<string>();
        let current: string | null = id;
        while (current !== null && !visited.has(current)) {
            visited.add(current);
            current = this.graph.getParent(current);
        }
        this.notifyIds(visited);
    }

    private clearUnread(id: string, affected: Set<string>): void {
        this.unread.delete(id);
        affected.add(id);
        for (const child of this.graph.getChildren(id)) {
            this.clearUnread(child, affected);
        }
        let parent = this.graph.getParent(id);
        while (parent !== null && !affected.has(parent)) {
            affected.add(parent);
            parent = this.graph.getParent(parent);
        }
    }

    private notifyIds(ids: Iterable<string>): void {
        const notified = new Set<RedDotListener>();
        for (const id of ids) {
            const listeners = this.listeners.get(id);
            if (listeners === undefined) {
                continue;
            }
            for (const listener of listeners) {
                if (notified.has(listener)) {
                    continue;
                }
                notified.add(listener);
                listener();
            }
        }
    }

    private notifyAll(): void {
        const notified = new Set<RedDotListener>();
        for (const listeners of this.listeners.values()) {
            for (const listener of listeners) {
                if (notified.has(listener)) {
                    continue;
                }
                notified.add(listener);
                listener();
            }
        }
    }

    private notifyChanged(): void {
        for (const listener of this.changeListeners) {
            listener();
        }
    }
}

function aggregate(
    aggregation: RedDotDefinition['aggregation'],
    values: readonly number[],
): number {
    switch (aggregation) {
        case 'sum':
            return values.reduce((total, value) => total + value, 0);
        case 'max':
            return Math.max(0, ...values);
        case 'any':
            return values.some((value) => value > 0) ? 1 : 0;
    }
}

function isSnapshot(value: unknown): value is RedDotSnapshot {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
        return false;
    }

    const snapshot = value as Readonly<Record<string, unknown>>;
    return (
        snapshot.version === 1 &&
        Array.isArray(snapshot.unread) &&
        snapshot.unread.every((id) => typeof id === 'string') &&
        Array.isArray(snapshot.conditions) &&
        snapshot.conditions.every((id) => typeof id === 'string')
    );
}
