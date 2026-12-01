import { QuestModule } from './QuestModule';
import type { QuestService } from './QuestService';

export function installQuest(service: QuestService): QuestModule {
    return new QuestModule(service);
}

export { QuestModule } from './QuestModule';
export { QuestService } from './QuestService';
export { QuestState } from './QuestState';
export type { QuestPersistence } from './QuestPersistence';
export type { QuestDefinition, QuestObjectiveDefinition, QuestSnapshot } from './QuestService';
