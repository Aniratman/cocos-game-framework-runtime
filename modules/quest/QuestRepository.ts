import { QuestState } from './QuestState';

export interface QuestRuntimeState {
    state: QuestState;
    readonly progress: Map<string, number>;
}

export class QuestRepository {
    private readonly states = new Map<string, QuestRuntimeState>();

    public ensure(questId: string): QuestRuntimeState {
        const existing = this.states.get(questId);
        if (existing !== undefined) {
            return existing;
        }

        const state: QuestRuntimeState = {
            state: QuestState.Inactive,
            progress: new Map(),
        };
        this.states.set(questId, state);
        return state;
    }

    public get(questId: string): QuestRuntimeState | undefined {
        return this.states.get(questId);
    }
}
