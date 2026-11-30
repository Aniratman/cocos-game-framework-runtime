import type { OperationResult } from '../../kernel/contracts/OperationResult';

export interface AudioPlayback {
    stop(): void;
    setVolume(volume: number): void;
}

export interface AudioBackend {
    play(cueId: string, volume: number): Promise<OperationResult<AudioPlayback>>;
    pauseAll(): void;
    resumeAll(): void;
}
