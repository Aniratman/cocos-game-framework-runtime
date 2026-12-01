import { DomainError, fail, succeed } from '@framework/kernel';
import type { OperationResult, SaveStorage } from '@framework/kernel';
import type { SettingsPersistence } from '@framework/settings';

export class CocosSettingsPersistence implements SettingsPersistence {
    public constructor(
        private readonly storage: SaveStorage,
        private readonly key: string,
    ) {}

    public async load(): Promise<OperationResult<Readonly<Record<string, unknown>>>> {
        try {
            const raw = await this.storage.read(this.key);
            if (raw === null) {
                return succeed({});
            }

            const parsed: unknown = JSON.parse(raw);
            if (!isRecord(parsed)) {
                return fail(
                    new DomainError('Settings save is not an object', 'invalid-settings-save'),
                );
            }

            return succeed(parsed);
        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : 'Unknown settings error';
            return fail(new DomainError(message, 'settings-load-error'));
        }
    }

    public async save(values: Readonly<Record<string, unknown>>): Promise<OperationResult<void>> {
        try {
            await this.storage.write(this.key, JSON.stringify(values));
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
