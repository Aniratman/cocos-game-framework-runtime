import { DomainError } from '../../kernel/contracts/DomainError';

import type { ConditionProvider } from './ConditionProvider';
import type {
    ComparisonOperator,
    ConditionDefinition,
    ConditionRegistry,
} from './ConditionRegistry';

export class ConditionEvaluator {
    public constructor(
        private readonly registry: ConditionRegistry,
        private readonly providers: ReadonlyMap<string, ConditionProvider>,
        private readonly eventCounts: ReadonlyMap<string, number>,
    ) {}

    public evaluate(id: string, visiting = new Set<string>()): boolean {
        if (visiting.has(id)) {
            throw new DomainError(`条件出现循环引用：${id}`, 'condition-cycle');
        }

        const definition = this.registry.get(id);
        visiting.add(id);
        try {
            return this.evaluateDefinition(definition, visiting);
        } finally {
            visiting.delete(id);
        }
    }

    private evaluateDefinition(definition: ConditionDefinition, visiting: Set<string>): boolean {
        switch (definition.type) {
            case 'compare':
                return this.compare(definition);
            case 'collection':
                return this.compareCollection(definition);
            case 'all':
                return definition.conditions.every((condition) =>
                    this.evaluate(condition, visiting),
                );
            case 'any':
                return definition.conditions.some((condition) =>
                    this.evaluate(condition, visiting),
                );
            case 'not':
                return !this.evaluate(definition.condition, visiting);
            case 'event':
                return (
                    (this.eventCounts.get(definition.event) ?? 0) >=
                    Math.max(1, definition.count ?? 1)
                );
        }
    }

    private compare(
        definition: Extract<ConditionDefinition, { readonly type: 'compare' }>,
    ): boolean {
        const provider = this.providers.get(definition.provider);
        if (provider === undefined) {
            throw new DomainError(
                `条件提供者不存在：${definition.provider}`,
                'missing-condition-provider',
            );
        }

        return compareValues(provider.getValue(), definition.operator, definition.value);
    }

    private compareCollection(
        definition: Extract<ConditionDefinition, { readonly type: 'collection' }>,
    ): boolean {
        const provider = this.providers.get(definition.provider);
        if (provider === undefined) {
            throw new DomainError(
                `Missing condition provider: ${definition.provider}`,
                'missing-condition-provider',
            );
        }

        const value = provider.getValue();
        const size = Array.isArray(value)
            ? value.length
            : value instanceof Set
              ? value.size
              : value !== null && typeof value === 'object'
                ? Object.keys(value).length
                : 0;
        return compareValues(size, definition.operator, definition.value);
    }
}

function compareValues(actual: unknown, operator: ComparisonOperator, expected: unknown): boolean {
    switch (operator) {
        case 'eq':
            return Object.is(actual, expected);
        case 'neq':
            return !Object.is(actual, expected);
        case 'gt':
            return typeof actual === 'number' && actual > Number(expected);
        case 'gte':
            return typeof actual === 'number' && actual >= Number(expected);
        case 'lt':
            return typeof actual === 'number' && actual < Number(expected);
        case 'lte':
            return typeof actual === 'number' && actual <= Number(expected);
    }
}
