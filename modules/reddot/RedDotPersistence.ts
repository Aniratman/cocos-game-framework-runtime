import type { OperationResult } from '../../kernel/contracts/OperationResult';

import type { RedDotSnapshot } from './RedDotService';

export interface RedDotPersistence {
    load(): Promise<OperationResult<RedDotSnapshot>>;
    save(snapshot: RedDotSnapshot): Promise<OperationResult<void>>;
}
