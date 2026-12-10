import type { OperationResult } from '../../kernel/contracts/OperationResult';

import type { QuestSnapshot } from './QuestService';

export interface QuestPersistence {
    load(): Promise<OperationResult<QuestSnapshot>>;
    save(snapshot: QuestSnapshot): Promise<OperationResult<void>>;
}
