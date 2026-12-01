import type { RuleService } from './RuleService';
import { RulesModule } from './RulesModule';

export function installRules(service: RuleService): RulesModule {
    return new RulesModule(service);
}

export { RuleService } from './RuleService';
export { RulesModule } from './RulesModule';
export type {
    AllCondition,
    AnyCondition,
    CollectionCondition,
    CompareCondition,
    ComparisonOperator,
    ConditionDefinition,
    EventCondition,
    NotCondition,
} from './ConditionRegistry';
export type { ConditionProvider } from './ConditionProvider';
