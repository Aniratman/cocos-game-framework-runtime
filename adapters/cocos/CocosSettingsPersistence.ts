import { DomainError, fail, succeed } from '@framework/kernel';
import type { OperationResult, SaveStorage } from '@framework/kernel';
import type { SettingsPersistence, SettingsSnapshot } from '@framework/settings';

export class CocosSettingsPersistence implements SettingsPersistence {
    public constructor(
        private readonly storage: SaveStorage,
        private readonly key: string,
    ) {}

    public async load(): Promise<OperationResult<SettingsSnapshot>> {
        try {
            const raw = await this.storage.read(this.key);
            if (raw === null) {
                return succeed({
                    version: 1,
                    values: {},
                });
            }

            const parsed: unknown = JSON.parse(raw);
            if (!isRecord(parsed)) {
                return fail(
                    new DomainError('Settings save is not an object', 'invalid-settings-save'),
                );
            }

            if (typeof parsed.version === 'number' && isRecord(parsed.values)) {
                return succeed({
                    version: parsed.version,
                    values: parsed.values,
                });
            }

            return succeed({
                version: 0,
                values: parsed,
            });
        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : 'Unknown settings error';
            return fail(new DomainError(message, 'settings-load-error'));
        }
    }

    public async save(snapshot: SettingsSnapshot): Promise<OperationResult<void>> {
        try {
            await this.storage.write(this.key, JSON.stringify(snapshot));
            return succeed(undefined);
        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : 'Unknown settings error';
            return fail(new DomainError(message, 'settings-save-error'));
        }
    }
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
