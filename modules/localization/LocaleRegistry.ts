import { DomainError } from '../../kernel/contracts/DomainError';

export type LocaleMessages = Readonly<Record<string, string>>;

export interface LocaleRegistryOptions {
    readonly defaultLocale: string;
    readonly locales: Readonly<Record<string, LocaleMessages>>;
    readonly fallbacks?: Readonly<Record<string, readonly string[]>>;
}

export class LocaleRegistry {
    public readonly defaultLocale: string;
    private readonly locales: Readonly<Record<string, LocaleMessages>>;
    private readonly fallbacks: Readonly<Record<string, readonly string[]>>;

    public constructor(options: LocaleRegistryOptions) {
        if (!(options.defaultLocale in options.locales)) {
            throw new DomainError('默认语言不存在', 'missing-default-locale');
        }

        this.defaultLocale = options.defaultLocale;
        this.locales = options.locales;
        this.fallbacks = options.fallbacks ?? {};
    }

    public has(locale: string): boolean {
        return locale in this.locales;
    }

    public getMessages(locale: string): LocaleMessages {
        const messages = this.locales[locale];
        if (messages === undefined) {
            throw new DomainError(`语言不存在：${locale}`, 'missing-locale');
        }

        return messages;
    }

    public getFallbackChain(locale: string): readonly string[] {
        const fallbacks = this.fallbacks[locale] ?? [this.defaultLocale];
        return [locale, ...fallbacks.filter((item) => item !== locale)];
    }
}
