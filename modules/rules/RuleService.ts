import { ConditionEvaluator } from './ConditionEvaluator';
import type { ConditionProvider } from './ConditionProvider';
import { ConditionRegistry } from './ConditionRegistry';
import type { ConditionDefinition } from './ConditionRegistry';

export class RuleService {
    private readonly registry: ConditionRegistry;
    private readonly providers = new Map<string, ConditionProvider>();
    private readonly evaluator: ConditionEvaluator;

    public constructor(definitions: Readonly<Record<string, ConditionDefinition>>) {
        this.registry = new ConditionRegistry(definitions);
        this.evaluator = new ConditionEvaluator(this.registry, this.providers);
    }

    public registerProvider(key: string, provider: () => unknown): void {
        if (this.providers.has(key)) {
            throw new Error(`条件提供者重复：${key}`);
        }

        this.providers.set(key, {
            getValue: provider,
        });
    }

    public define(id: string, definition: ConditionDefinition): void {
        this.registry.define(id, definition);
    }

    public evaluate(id: string): boolean {
        return this.evaluator.evaluate(id);
    }
}
