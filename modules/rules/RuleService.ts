import type { Disposable } from '../../kernel/contracts/Disposable';
import { DomainError } from '../../kernel/contracts/DomainError';

import { ConditionEvaluator } from './ConditionEvaluator';
import type { ConditionProvider } from './ConditionProvider';
import { ConditionRegistry } from './ConditionRegistry';
import type { ConditionDefinition } from './ConditionRegistry';

export class RuleService {
    private readonly registry: ConditionRegistry;
    private readonly providers = new Map<string, ConditionProvider>();
    private readonly evaluator: ConditionEvaluator;
    private readonly eventCounts = new Map<string, number>();
    private readonly listeners = new Set<() => void>();

    public constructor(definitions: Readonly<Record<string, ConditionDefinition>>) {
        this.registry = new ConditionRegistry(definitions);
        this.evaluator = new ConditionEvaluator(this.registry, this.providers, this.eventCounts);
    }

    public registerProvider(key: string, provider: () => unknown): void {
        if (this.providers.has(key)) {
            throw new DomainError(`Condition provider already registered: ${key}`);
        }

        this.providers.set(key, {
            getValue: provider,
        });
    }

    public define(id: string, definition: ConditionDefinition): void {
        this.registry.define(id, definition);
        this.notify();
    }

    public evaluate(id: string): boolean {
        return this.evaluator.evaluate(id);
    }

    public recordEvent(event: string): void {
        if (event.trim().length === 0) {
            throw new DomainError('Condition event must not be empty', 'invalid-condition-event');
        }

        this.eventCounts.set(event, (this.eventCounts.get(event) ?? 0) + 1);
        this.notify();
    }

    public eventNames(): readonly string[] {
        return Array.from(
            new Set(
                this.registry
                    .all()
                    .flatMap(([, definition]) =>
                        definition.type === 'event' ? [definition.event] : [],
                    ),
            ),
        );
    }

    public observe(listener: () => void): Disposable {
        this.listeners.add(listener);
        return {
            dispose: () => {
                this.listeners.delete(listener);
            },
        };
    }

    public refresh(): void {
        this.notify();
    }

    private notify(): void {
        for (const listener of this.listeners) {
            listener();
        }
    }
}
