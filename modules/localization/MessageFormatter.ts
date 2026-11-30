export type MessageParameter = string | number | boolean;
export type MessageParameters = Readonly<Record<string, MessageParameter>>;

export class MessageFormatter {
    public format(template: string, parameters: MessageParameters = {}): string {
        return template.replace(/\{([a-zA-Z0-9_.-]+)\}/g, (match, name: string) => {
            const value = parameters[name];
            return value === undefined ? match : String(value);
        });
    }
}
