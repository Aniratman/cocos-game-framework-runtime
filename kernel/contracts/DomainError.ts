export interface DomainErrorOptions {
    readonly cause?: unknown;
}

export class DomainError extends Error {
    public readonly code: string;

    public constructor(message: string, code = 'domain-error', options?: DomainErrorOptions) {
        super(message, options);
        this.name = 'DomainError';
        this.code = code;
    }
}
