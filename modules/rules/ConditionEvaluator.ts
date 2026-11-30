import { DomainError } from '../../kernel/contracts/DomainError';

import type { ConditionProvider } from './ConditionProvider';
import type { ConditionDefinition, ConditionRegistry } from './ConditionRegistry';

export class ConditionEvaluator {
    public constructor(
        private readonly registry: ConditionRegistry,
        private readonly providers: ReadonlyMap<string, ConditionProvider>,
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

        const actual = provider.getValue();
        switch (definition.operator) {
            case 'eq':
                return Object.is(actual, definition.value);
            case 'neq':
                return !Object.is(actual, definition.value);
            case 'gt':
                return typeof actual === 'number' && actual > Number(definition.value);
            case 'gte':
                return typeof actual === 'number' && actual >= Number(definition.value);
            case 'lt':
                return typeof actual === 'number' && actual < Number(definition.value);
            case 'lte':
                return typeof actual === 'number' && actual <= Number(definition.value);
        }
    }
}
