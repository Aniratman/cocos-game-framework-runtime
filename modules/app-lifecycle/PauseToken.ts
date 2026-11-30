import type { Disposable } from '../../kernel/contracts/Disposable';

export class PauseToken implements Disposable {
    private released = false;

    public constructor(
        public readonly reason: string,
        private readonly release: () => void,
    ) {}

    public dispose(): void {
        if (this.released) {
            return;
        }

        this.released = true;
        this.release();
    }
}
