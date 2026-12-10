import type { Disposable } from '../../kernel/contracts/Disposable';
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
    readonly target?: string;
}

export interface QuestDefinition {
    readonly objectives: readonly QuestObjectiveDefinition[];
    readonly rewards?: readonly RewardGrant[];
    readonly dependsOn?: string;
    readonly autoComplete?: boolean;
}

export interface QuestSnapshot {
    readonly version: 1;
    readonly quests: Readonly<
        Record<
            string,
            {
                readonly state: QuestState;
                readonly progress: Readonly<Record<string, number>>;
            }
        >
    >;
}

export class QuestService {
    private readonly repository = new QuestRepository();
    private readonly changedListeners = new Set<() => void>();

    public constructor(
        private readonly definitions: Readonly<Record<string, QuestDefinition>>,
        private readonly rewards?: RewardService,
    ) {
        for (const [questId, definition] of Object.entries(definitions)) {
            if (
                definition.dependsOn !== undefined &&
                definitions[definition.dependsOn] === undefined
            ) {
                throw new DomainError(
                    `Missing quest dependency: ${questId} -> ${definition.dependsOn}`,
                    'missing-quest-dependency',
                );
            }
        }
    }

    public async activate(questId: string): Promise<OperationResult<void>> {
        const definition = this.definitions[questId];
        if (definition === undefined) {
            return fail(new DomainError(`Missing quest: ${questId}`, 'missing-quest'));
        }

        const state = this.repository.ensure(questId);
        if (state.state !== QuestState.Inactive) {
            return succeed(undefined);
        }

        if (!this.dependenciesSatisfied(definition)) {
            return succeed(undefined);
        }

        state.state = QuestState.Active;
        this.notifyChanged();
        return succeed(undefined);
    }

    public async advanceObjective(
        objectiveId: string,
        amount: number,
    ): Promise<OperationResult<void>> {
        if (!Number.isInteger(amount) || amount <= 0) {
            return fail(
                new DomainError(
                    'Objective progress must be a positive integer',
                    'invalid-objective-progress',
                ),
            );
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

            this.applyProgress(questId, definition, objective, amount);
            return succeed(undefined);
        }

        return fail(
            new DomainError(`Objective is not active: ${objectiveId}`, 'objective-not-active'),
        );
    }

    public async handleEvent(event: string, payload: object): Promise<void> {
        for (const [questId, definition] of Object.entries(this.definitions)) {
            const state = this.repository.ensure(questId);
            if (state.state !== QuestState.Active) {
                continue;
            }

            let changed = false;
            for (const objective of definition.objectives) {
                if (objective.event !== event || !matchesTarget(objective.target, payload)) {
                    continue;
                }

                const current = state.progress.get(objective.id) ?? 0;
                if (current >= objective.count) {
                    continue;
                }

                state.progress.set(objective.id, Math.min(objective.count, current + 1));
                changed = true;
            }

            if (changed) {
                this.finishIfComplete(questId, definition, state);
                this.notifyChanged();
            }
        }
    }

    public async claimReward(questId: string): Promise<OperationResult<void>> {
        const definition = this.definitions[questId];
        const state = this.repository.get(questId);
        if (definition === undefined || state === undefined) {
            return fail(new DomainError(`Missing quest: ${questId}`, 'missing-quest'));
        }

        if (state.state !== QuestState.Completed) {
            return fail(new DomainError('Quest is not completed', 'quest-not-completed'));
        }

        if (this.rewards === undefined && (definition.rewards?.length ?? 0) > 0) {
            return fail(
                new DomainError('Quest reward service is unavailable', 'missing-reward-service'),
            );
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

        if (state.state === QuestState.Completed) {
            state.state = QuestState.Rewarded;
            this.notifyChanged();
        }
        return succeed(undefined);
    }

    public async complete(questId: string): Promise<OperationResult<void>> {
        const definition = this.definitions[questId];
        const state = this.repository.get(questId);
        if (definition === undefined || state === undefined) {
            return fail(new DomainError(`Missing quest: ${questId}`, 'missing-quest'));
        }
        if (state.state !== QuestState.Active) {
            return fail(new DomainError('Quest is not active', 'quest-not-active'));
        }
        if (!this.isComplete(definition, state.progress)) {
            return fail(new DomainError('Quest objectives are incomplete', 'quest-incomplete'));
        }

        this.completeQuest(questId, state);
        this.notifyChanged();
        return succeed(undefined);
    }

    public getState(questId: string): QuestState | null {
        return this.repository.get(questId)?.state ?? null;
    }

    public eventNames(): readonly string[] {
        return Array.from(
            new Set(
                Object.values(this.definitions).flatMap((definition) =>
                    definition.objectives.map((objective) => objective.event),
                ),
            ),
        );
    }

    public exportSnapshot(): QuestSnapshot {
        const quests: Record<
            string,
            {
                state: QuestState;
                progress: Record<string, number>;
            }
        > = {};
        for (const [questId, state] of this.repository.entries()) {
            quests[questId] = {
                state: state.state,
                progress: Object.fromEntries(state.progress),
            };
        }

        return {
            version: 1,
            quests,
        };
    }

    public restoreSnapshot(snapshot: QuestSnapshot): OperationResult<void> {
        if (!isQuestSnapshot(snapshot)) {
            return fail(new DomainError('Invalid quest snapshot', 'invalid-quest-snapshot'));
        }

        const restored = new Map<string, { state: QuestState; progress: Map<string, number> }>();
        for (const [questId, saved] of Object.entries(snapshot.quests)) {
            if (this.definitions[questId] === undefined || !isQuestState(saved.state)) {
                continue;
            }

            const progress = new Map<string, number>();
            for (const [objectiveId, value] of Object.entries(saved.progress)) {
                if (Number.isInteger(value) && value >= 0) {
                    progress.set(objectiveId, value);
                }
            }
            restored.set(questId, {
                state: saved.state,
                progress,
            });
        }

        this.repository.replace(restored);
        this.notifyChanged();
        return succeed(undefined);
    }

    public observeChanges(listener: () => void): Disposable {
        this.changedListeners.add(listener);
        return {
            dispose: () => {
                this.changedListeners.delete(listener);
            },
        };
    }

    private applyProgress(
        questId: string,
        definition: QuestDefinition,
        objective: QuestObjectiveDefinition,
        amount: number,
    ): void {
        const state = this.repository.ensure(questId);
        const next = Math.min(objective.count, (state.progress.get(objective.id) ?? 0) + amount);
        state.progress.set(objective.id, next);
        this.finishIfComplete(questId, definition, state);
        this.notifyChanged();
    }

    private finishIfComplete(
        questId: string,
        definition: QuestDefinition,
        state: ReturnType<QuestRepository['ensure']>,
    ): void {
        if (
            definition.autoComplete === false ||
            state.state !== QuestState.Active ||
            !this.isComplete(definition, state.progress)
        ) {
            return;
        }

        this.completeQuest(questId, state);
    }

    private completeQuest(questId: string, state: ReturnType<QuestRepository['ensure']>): void {
        state.state = QuestState.Completed;
        for (const [dependentId, dependent] of Object.entries(this.definitions)) {
            if (dependent.dependsOn === questId) {
                void this.activate(dependentId);
            }
        }
    }

    private dependenciesSatisfied(definition: QuestDefinition): boolean {
        if (definition.dependsOn === undefined) {
            return true;
        }

        const dependency = this.repository.get(definition.dependsOn)?.state;
        return dependency === QuestState.Completed || dependency === QuestState.Rewarded;
    }

    private isComplete(
        definition: QuestDefinition,
        progress: ReadonlyMap<string, number>,
    ): boolean {
        return definition.objectives.every(
            (objective) => (progress.get(objective.id) ?? 0) >= objective.count,
        );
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

    private notifyChanged(): void {
        for (const listener of this.changedListeners) {
            listener();
        }
    }
}

function matchesTarget(target: string | undefined, payload: object): boolean {
    if (target === undefined || target.length === 0) {
        return true;
    }

    return containsValue(payload, target, new Set<unknown>());
}

function containsValue(value: unknown, target: string, visiting: Set<unknown>): boolean {
    if (typeof value === 'string' || typeof value === 'number') {
        return String(value) === target;
    }
    if (value === null || typeof value !== 'object' || visiting.has(value)) {
        return false;
    }

    visiting.add(value);
    const values = Array.isArray(value)
        ? value
        : Object.values(value as Readonly<Record<string, unknown>>);
    return values.some((item) => containsValue(item, target, visiting));
}

function isQuestState(value: unknown): value is QuestState {
    return Object.values(QuestState).includes(value as QuestState);
}

function isQuestSnapshot(value: unknown): value is QuestSnapshot {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
        return false;
    }

    const snapshot = value as Readonly<Record<string, unknown>>;
    if (snapshot.version !== 1 || !isRecord(snapshot.quests)) {
        return false;
    }

    return Object.values(snapshot.quests).every((quest) => {
        if (!isRecord(quest) || !isQuestState(quest.state) || !isRecord(quest.progress)) {
            return false;
        }
        return Object.values(quest.progress).every(
            (progress) =>
                typeof progress === 'number' && Number.isInteger(progress) && progress >= 0,
        );
    });
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}
