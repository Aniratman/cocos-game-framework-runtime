import { DomainError } from '../../kernel/contracts/DomainError';
import { fail, isFailure, succeed } from '../../kernel/contracts/OperationResult';
import type { OperationResult } from '../../kernel/contracts/OperationResult';
import type { RewardGrant, RewardService } from '../reward';

import { QuestRepository } from './QuestRepository';
import { QuestState } from './QuestState';

export interface QuestObjectiveDefinition {
    readonly id: string;
    readonly event: string;
    readonly count: number;
}

export interface QuestDefinition {
    readonly objectives: readonly QuestObjectiveDefinition[];
    readonly rewards?: readonly RewardGrant[];
}

export class QuestService {
    private readonly repository = new QuestRepository();

    public constructor(
        private readonly definitions: Readonly<Record<string, QuestDefinition>>,
        private readonly rewards?: RewardService,
    ) {}

    public async activate(questId: string): Promise<OperationResult<void>> {
        const definition = this.definitions[questId];
        if (definition === undefined) {
            return fail(new DomainError(`任务不存在：${questId}`, 'missing-quest'));
        }

        const state = this.repository.ensure(questId);
        if (state.state === QuestState.Inactive) {
            state.state = QuestState.Active;
        }
        return succeed(undefined);
    }

    public async advanceObjective(
        objectiveId: string,
        amount: number,
    ): Promise<OperationResult<void>> {
        if (!Number.isInteger(amount) || amount <= 0) {
            return fail(new DomainError('目标进度增量必须为正整数', 'invalid-objective-progress'));
        }

        for (const [questId, definition] of Object.entries(this.definitions)) {
            const state = this.repository.ensure(questId);
            if (state.state !== QuestState.Active) {
                continue;
            }

            const objective = this.currentObjective(definition, state.progress);
            if (objective?.id !== objectiveId) {
                continue;
            }

            const next = Math.min(
                objective.count,
                (state.progress.get(objective.id) ?? 0) + amount,
            );
            state.progress.set(objective.id, next);
            if (state.progress.size >= definition.objectives.length) {
                state.state = QuestState.Completed;
            }
            return succeed(undefined);
        }

        return fail(new DomainError(`当前没有可推进目标：${objectiveId}`, 'objective-not-active'));
    }

    public async claimReward(questId: string): Promise<OperationResult<void>> {
        const definition = this.definitions[questId];
        const state = this.repository.get(questId);
        if (definition === undefined || state === undefined) {
            return fail(new DomainError(`任务不存在：${questId}`, 'missing-quest'));
        }

        if (state.state !== QuestState.Completed) {
            return fail(new DomainError('任务尚未完成', 'quest-not-completed'));
        }

        if (this.rewards !== undefined && definition.rewards !== undefined) {
            const result = await this.rewards.grant({
                idempotencyKey: `quest:${questId}`,
                rewards: definition.rewards,
            });
            if (isFailure(result)) {
                return result;
            }
        }

        state.state = QuestState.Rewarded;
        return succeed(undefined);
    }

    public getState(questId: string): QuestState | null {
        return this.repository.get(questId)?.state ?? null;
    }

    private currentObjective(
        definition: QuestDefinition,
        progress: ReadonlyMap<string, number>,
    ): QuestObjectiveDefinition | null {
        for (const objective of definition.objectives) {
            if ((progress.get(objective.id) ?? 0) < objective.count) {
                return objective;
            }
        }

        return null;
    }
}
