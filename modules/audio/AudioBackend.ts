import type { OperationResult } from '../../kernel/contracts/OperationResult';

export interface AudioPlayback {
    /** 在播放自然结束时完成。支持此通知的后端也可以在手动停止时完成。 */
    readonly finished?: Promise<void>;
    stop(): void;
    setVolume(volume: number): void;
}

export interface AudioBackend {
    play(cueId: string, volume: number): Promise<OperationResult<AudioPlayback>>;
    pauseAll(): void;
    resumeAll(): void;
}
