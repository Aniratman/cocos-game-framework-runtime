export type ComparisonOperator = 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte';

export interface CompareCondition {
    readonly type: 'compare';
    readonly provider: string;
    readonly operator: ComparisonOperator;
    readonly value: unknown;
}

export interface AllCondition {
    readonly type: 'all';
    readonly conditions: readonly string[];
}

export interface AnyCondition {
    readonly type: 'any';
    readonly conditions: readonly string[];
}

export interface NotCondition {
    readonly type: 'not';
    readonly condition: string;
}

export interface EventCondition {
    readonly type: 'event';
    readonly event: string;
    readonly count?: number;
}

export interface CollectionCondition {
    readonly type: 'collection';
    readonly provider: string;
    readonly operator: ComparisonOperator;
    readonly value: unknown;
}

export type ConditionDefinition =
    | CompareCondition
    | CollectionCondition
    | AllCondition
    | AnyCondition
    | NotCondition
    | EventCondition;

export class ConditionRegistry {
    private readonly definitions = new Map<string, ConditionDefinition>();

    public constructor(definitions: Readonly<Record<string, ConditionDefinition>>) {
        for (const [id, definition] of Object.entries(definitions)) {
            this.define(id, definition);
        }
    }

    public define(id: string, definition: ConditionDefinition): void {
        if (id.trim().length === 0) {
            throw new Error('条件 ID 不能为空');
        }

        this.definitions.set(id, Object.freeze({ ...definition }));
    }

    public get(id: string): ConditionDefinition {
        const definition = this.definitions.get(id);
        if (definition === undefined) {
            throw new Error(`条件不存在：${id}`);
        }

        return definition;
    }

    public all(): readonly [string, ConditionDefinition][] {
        return Array.from(this.definitions.entries());
    }
}
