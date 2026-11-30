import type { OperationResult } from '../../kernel/contracts/OperationResult';

export interface SettingsPersistence {
    load(): Promise<OperationResult<Readonly<Record<string, unknown>>>>;
    save(values: Readonly<Record<string, unknown>>): Promise<OperationResult<void>>;
}
