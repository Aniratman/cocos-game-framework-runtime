import { DomainError } from '../contracts/DomainError';

import { ConfigTable } from './ConfigTable';
import type { ConfigRow } from './ConfigTable';

export class ConfigRepository {
    private readonly tables = new Map<string, ConfigTable<ConfigRow>>();

    public register<Row extends ConfigRow>(
        tableKey: string,
        rows: readonly Row[],
    ): ConfigTable<Row> {
        if (tableKey.trim().length === 0) {
            throw new DomainError('配置表键不能为空', 'invalid-config-table-key');
        }

        if (this.tables.has(tableKey)) {
            throw new DomainError(`配置表重复注册：${tableKey}`, 'duplicate-config-table');
        }

        const table = new ConfigTable(rows);
        this.tables.set(tableKey, table);
        return table;
    }

    public getTable<Row extends ConfigRow>(tableKey: string): ConfigTable<Row> {
        const table = this.tables.get(tableKey);
        if (table === undefined) {
            throw new DomainError(`配置表不存在：${tableKey}`, 'missing-config-table');
        }

        return table as ConfigTable<Row>;
    }

    public getById<Row extends ConfigRow>(tableKey: string, id: string): Row | undefined {
        return this.getTable<Row>(tableKey).getById(id);
    }

    public hasTable(tableKey: string): boolean {
        return this.tables.has(tableKey);
    }
}
