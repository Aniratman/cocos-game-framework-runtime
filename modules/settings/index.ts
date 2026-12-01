export { SettingsModule } from './SettingsModule';
import { SettingsModule } from './SettingsModule';
import type { SettingsService } from './SettingsService';

export function installSettings(service: SettingsService): SettingsModule {
    return new SettingsModule(service);
}

export { SettingsRegistry } from './SettingsRegistry';
export { SettingsService } from './SettingsService';
export { SettingToken } from './SettingsToken';
export type {
    SettingsChange,
    SettingsInitializeOptions,
    SettingsMigration,
} from './SettingsService';
export type { SettingTokenOptions } from './SettingsToken';
export type { SettingsPersistence, SettingsSnapshot } from './SettingsPersistence';
