export type RedDotMode = 'dot' | 'count' | 'new';
export type RedDotAggregation = 'any' | 'sum' | 'max';

export interface RedDotDefinition {
    readonly id: string;
    readonly parentId: string | null;
    readonly mode: RedDotMode;
    readonly aggregation: RedDotAggregation;
    readonly conditionKey?: string;
    readonly visibleByDefault?: boolean;
    readonly priority?: number;
}

export interface RedDotState {
    readonly mode: RedDotMode;
    readonly count: number;
    readonly isNew: boolean;
    readonly visible: boolean;
    readonly priority: number;
}
