import type { OperationResult } from '../../kernel/contracts/OperationResult';

export interface SettingsSnapshot {
    readonly version: number;
    readonly values: Readonly<Record<string, unknown>>;
}

export interface SettingsPersistence {
    load(): Promise<OperationResult<SettingsSnapshot>>;
    save(snapshot: SettingsSnapshot): Promise<OperationResult<void>>;
}
