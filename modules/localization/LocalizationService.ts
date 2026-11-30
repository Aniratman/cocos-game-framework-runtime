import type { Disposable } from '../../kernel/contracts/Disposable';
import { DomainError } from '../../kernel/contracts/DomainError';
import { fail, succeed } from '../../kernel/contracts/OperationResult';
import type { OperationResult } from '../../kernel/contracts/OperationResult';

import type { LocaleRegistryOptions } from './LocaleRegistry';
import { LocaleRegistry } from './LocaleRegistry';
import { MessageFormatter } from './MessageFormatter';
import type { MessageParameters } from './MessageFormatter';

type LocaleListener = (locale: string) => void;

export class LocalizationService {
    private readonly registry: LocaleRegistry;
    private readonly formatter = new MessageFormatter();
    private readonly listeners = new Set<LocaleListener>();
    private currentLocale: string;

    public constructor(options: LocaleRegistryOptions) {
        this.registry = new LocaleRegistry(options);
        this.currentLocale = this.registry.defaultLocale;
    }

    public get locale(): string {
        return this.currentLocale;
    }

    public setLocale(locale: string): OperationResult<void> {
        if (!this.registry.has(locale)) {
            return fail(new DomainError(`语言不存在：${locale}`, 'missing-locale'));
        }

        this.currentLocale = locale;
        for (const listener of this.listeners) {
            listener(locale);
        }

        return succeed(undefined);
    }

    public translate(key: string, parameters: MessageParameters = {}): string {
        for (const locale of this.registry.getFallbackChain(this.currentLocale)) {
            const messages = this.registry.getMessages(locale);
            const template = messages[key];
            if (template !== undefined) {
                return this.formatter.format(template, parameters);
            }
        }

        return `[[${key}]]`;
    }

    public observe(listener: LocaleListener): Disposable {
        this.listeners.add(listener);
        return {
            dispose: () => {
                this.listeners.delete(listener);
            },
        };
    }

    public dispose(): void {
        this.listeners.clear();
    }
}
