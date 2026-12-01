import { DomainError } from '../../kernel/contracts/DomainError';

import type { RedDotDefinition } from './RedDotState';

export class RedDotGraph {
    private readonly nodes = new Map<string, RedDotDefinition>();
    private readonly children = new Map<string, string[]>();

    public constructor(definitions: readonly RedDotDefinition[]) {
        for (const definition of definitions) {
            if (this.nodes.has(definition.id)) {
                throw new DomainError(`红点节点重复：${definition.id}`, 'duplicate-red-dot');
            }
            this.nodes.set(definition.id, Object.freeze({ ...definition }));
        }

        for (const definition of definitions) {
            if (definition.parentId !== null && !this.nodes.has(definition.parentId)) {
                throw new DomainError(
                    `红点父节点不存在：${definition.parentId}`,
                    'missing-red-dot-parent',
                );
            }
            if (definition.parentId !== null) {
                const entries = this.children.get(definition.parentId) ?? [];
                entries.push(definition.id);
                this.children.set(definition.parentId, entries);
            }
        }

        for (const definition of definitions) {
            this.assertAcyclic(definition.id);
        }
    }

    public get(id: string): RedDotDefinition | undefined {
        return this.nodes.get(id);
    }

    public getChildren(id: string): readonly string[] {
        return this.children.get(id) ?? [];
    }

    public getParent(id: string): string | null {
        return this.nodes.get(id)?.parentId ?? null;
    }

    public all(): readonly RedDotDefinition[] {
        return Array.from(this.nodes.values());
    }

    private assertAcyclic(id: string): void {
        const visited = new Set<string>();
        let current = this.nodes.get(id);
        while (current?.parentId !== null && current?.parentId !== undefined) {
            if (visited.has(current.parentId)) {
                throw new DomainError(`红点父节点循环：${id}`, 'red-dot-cycle');
            }
            visited.add(current.parentId);
            current = this.nodes.get(current.parentId);
        }
    }
}
