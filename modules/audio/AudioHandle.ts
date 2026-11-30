import type { Disposable } from '../../kernel/contracts/Disposable';

import type { AudioPlayback } from './AudioBackend';

export class AudioHandle implements Disposable {
    private disposed = false;

    public constructor(
        private readonly playback: AudioPlayback,
        private readonly release: () => void,
    ) {}

    public setVolume(volume: number): void {
        if (!this.disposed) {
            this.playback.setVolume(volume);
        }
    }

    public dispose(): void {
        if (this.disposed) {
            return;
        }

        this.disposed = true;
        this.playback.stop();
        this.release();
    }
}
