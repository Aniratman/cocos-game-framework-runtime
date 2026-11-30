export class NotificationService {
    private readonly pending: string[] = [];

    public toast(message: string): void {
        this.pending.push(message);
    }

    public drain(): readonly string[] {
        const messages = [...this.pending];
        this.pending.length = 0;
        return messages;
    }
}
