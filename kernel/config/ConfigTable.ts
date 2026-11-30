import { DomainError } from '../contracts/DomainError';

export interface ConfigRow {
    readonly id: string;
}

export class ConfigTable<Row extends ConfigRow> {
    private readonly rows: readonly Row[];
    private readonly rowsById: ReadonlyMap<string, Row>;

    public constructor(rows: readonly Row[]) {
        const index = new Map<string, Row>();
        const copiedRows: Row[] = [];

        for (const row of rows) {
            const id = row.id.trim();
            if (id.length === 0) {
                throw new DomainError('配置主键不能为空', 'invalid-config-id');
            }

            if (index.has(id)) {
                throw new DomainError(`配置主键重复：${id}`, 'duplicate-config-id');
            }

            const copied = Object.freeze({ ...row });
            index.set(id, copied);
            copiedRows.push(copied);
        }

        this.rows = Object.freeze(copiedRows);
        this.rowsById = index;
    }

    public getById(id: string): Row | undefined {
        return this.rowsById.get(id);
    }

    public getAll(): readonly Row[] {
        return this.rows;
    }

    public get size(): number {
        return this.rows.length;
    }
}
