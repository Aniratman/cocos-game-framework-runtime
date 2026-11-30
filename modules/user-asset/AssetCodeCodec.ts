import { DomainError } from '../../kernel/contracts/DomainError';

import type { AssetCode, AssetCodeParts } from './AssetCode';
import type { AssetCodeLayoutDefinition } from './AssetCodeLayout';

export class AssetCodeCodec {
    private readonly versionShift: number;
    private readonly domainShift: number;
    private readonly kindShift: number;
    private readonly versionMask: number;
    private readonly domainMask: number;
    private readonly kindMask: number;
    private readonly serialMask: number;

    public constructor(private readonly layout: AssetCodeLayoutDefinition) {
        this.versionShift = layout.domainBits + layout.kindBits + layout.serialBits;
        this.domainShift = layout.kindBits + layout.serialBits;
        this.kindShift = layout.serialBits;
        this.versionMask = bitMask(layout.versionBits);
        this.domainMask = bitMask(layout.domainBits);
        this.kindMask = bitMask(layout.kindBits);
        this.serialMask = bitMask(layout.serialBits);
    }

    public pack(parts: AssetCodeParts): AssetCode {
        this.assertRange('layoutVersion', parts.layoutVersion, this.versionMask);
        this.assertRange('domain', parts.domain, this.domainMask);
        this.assertRange('kind', parts.kind, this.kindMask);
        this.assertRange('serial', parts.serial, this.serialMask);

        return (
            ((parts.layoutVersion << this.versionShift) |
                (parts.domain << this.domainShift) |
                (parts.kind << this.kindShift) |
                parts.serial) >>>
            0
        );
    }

    public unpack(code: AssetCode): AssetCodeParts {
        if (!Number.isInteger(code) || code < 0 || code > 0xffffffff) {
            throw new DomainError('AssetCode 必须是 32 位无符号整数', 'invalid-asset-code');
        }

        return {
            layoutVersion: (code >>> this.versionShift) & this.versionMask,
            domain: (code >>> this.domainShift) & this.domainMask,
            kind: (code >>> this.kindShift) & this.kindMask,
            serial: code & this.serialMask,
        };
    }

    public validate(code: AssetCode): boolean {
        try {
            return this.unpack(code).layoutVersion === this.layout.layoutVersion;
        } catch {
            return false;
        }
    }

    private assertRange(name: string, value: number, mask: number): void {
        if (!Number.isInteger(value) || value < 0 || value > mask) {
            throw new DomainError(`${name} 超出位域范围`, 'asset-code-range-error');
        }
    }
}

function bitMask(bits: number): number {
    return (1 << bits) - 1;
}
