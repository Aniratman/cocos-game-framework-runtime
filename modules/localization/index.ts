import { LocalizationModule } from './LocalizationModule';
import type { LocalizationService } from './LocalizationService';

export function installLocalization(service: LocalizationService): LocalizationModule {
    return new LocalizationModule(service);
}

export { LocalizationModule } from './LocalizationModule';
export { LocalizationService } from './LocalizationService';
export type { LocalizationProvider } from './LocalizationProvider';
export type { LocaleMessages, LocaleRegistryOptions } from './LocaleRegistry';
export type { MessageParameter, MessageParameters } from './MessageFormatter';
