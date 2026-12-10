import type { Disposable } from '../../kernel/contracts/Disposable';

import type { AudioPlayback } from './AudioBackend';

export class AudioHandle implements Disposable {
    private disposed = false;

    public constructor(
        private readonly playback: AudioPlayback,
        private readonly release: () => void,
    ) {
        void playback.finished?.then(() => this.close(false));
    }

    public setVolume(volume: number): void {
        if (!this.disposed) {
            this.playback.setVolume(volume);
        }
    }

    public dispose(): void {
        this.close(true);
    }

    private close(stop: boolean): void {
        if (this.disposed) {
            return;
        }

        this.disposed = true;
        try {
            if (stop) {
                this.playback.stop();
            }
        } finally {
            this.release();
        }
    }
}
