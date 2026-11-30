import { RedDotGraph } from './RedDotGraph';
import type { RedDotDefinition, RedDotState } from './RedDotState';

export class RedDotService {
    private readonly graph: RedDotGraph;
    private readonly counts = new Map<string, number>();
    private readonly unread = new Set<string>();

    public constructor(definitions: readonly RedDotDefinition[]) {
        this.graph = new RedDotGraph(definitions);
    }

    public setCount(id: string, count: number): void {
        this.requireNode(id);
        this.counts.set(id, Math.max(0, Math.floor(count)));
        this.unread.add(id);
    }

    public get(id: string): RedDotState | null {
        const node = this.graph.get(id);
        if (node === undefined) {
            return null;
        }

        const ownCount = this.counts.get(id) ?? 0;
        const childStates = this.graph.getChildren(id).map((child) => this.get(child));
        const childCount = aggregate(
            node.aggregation,
            childStates.map((state) => state?.count ?? 0),
        );
        const count =
            node.aggregation === 'sum' ? ownCount + childCount : Math.max(ownCount, childCount);
        const isNew = this.unread.has(id) || childStates.some((state) => state?.isNew === true);

        return {
            mode: node.mode,
            count,
            isNew,
        };
    }

    public markRead(id: string): void {
        this.requireNode(id);
        this.unread.delete(id);
        for (const child of this.graph.getChildren(id)) {
            this.markRead(child);
        }
    }

    private requireNode(id: string): RedDotDefinition {
        const node = this.graph.get(id);
        if (node === undefined) {
            throw new Error(`红点节点不存在：${id}`);
        }
        return node;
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
