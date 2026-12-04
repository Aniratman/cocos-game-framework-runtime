import { DomainError } from '../../kernel/contracts/DomainError';
import { fail, isFailure, succeed } from '../../kernel/contracts/OperationResult';
import type { OperationResult } from '../../kernel/contracts/OperationResult';

import type { AudioBackend } from './AudioBackend';
import type { AudioCueConfig } from './AudioBus';
import { AudioHandle } from './AudioHandle';

export class AudioService {
    private readonly cues = new Map<string, AudioCueConfig>();
    private readonly active = new Map<string, number>();
    private readonly handles = new Set<AudioHandle>();
    private masterVolume = 1;
    private muted = false;
    private generation = 0;

    public constructor(private readonly backend: AudioBackend) {}

    public configureCue(cueId: string, config: AudioCueConfig): void {
        if (!Number.isInteger(config.maxConcurrent) || config.maxConcurrent < 1) {
            throw new DomainError('音频并发上限必须为正整数', 'invalid-audio-concurrency');
        }

        this.cues.set(cueId, config);
    }

    public async play(cueId: string): Promise<OperationResult<AudioHandle>> {
        const config = this.cues.get(cueId);
        if (config === undefined) {
            return fail(new DomainError(`音频提示音未配置：${cueId}`, 'missing-audio-cue'));
        }

        const count = this.active.get(cueId) ?? 0;
        if (count >= config.maxConcurrent) {
            return fail(new DomainError(`音频并发超限：${cueId}`, 'audio-concurrency-exceeded'));
        }

        const generation = this.generation;
        this.active.set(cueId, count + 1);
        try {
            const result = await this.backend.play(cueId, this.muted ? 0 : this.masterVolume);
            if (isFailure(result)) {
                this.release(cueId);
                return result;
            }
            if (generation !== this.generation) {
                result.value.stop();
                this.release(cueId);
                return fail(new DomainError('Audio playback cancelled', 'audio-play-cancelled'));
            }

            const handle = new AudioHandle(result.value, () => {
                this.handles.delete(handle);
                this.release(cueId);
            });
            this.handles.add(handle);
            return succeed(handle);
        } catch (error: unknown) {
            this.release(cueId);
            const message = error instanceof Error ? error.message : 'Audio playback failed';
            return fail(new DomainError(message, 'audio-play-error'));
        }
    }

    public setMasterVolume(volume: number): void {
        this.masterVolume = Math.min(1, Math.max(0, volume));
        for (const handle of this.handles) {
            handle.setVolume(this.muted ? 0 : this.masterVolume);
        }
    }

    public setMuted(muted: boolean): void {
        this.muted = muted;
        this.setMasterVolume(this.masterVolume);
    }

    public pauseAll(): void {
        this.backend.pauseAll();
    }

    public resumeAll(): void {
        this.backend.resumeAll();
    }

    public dispose(): void {
        this.generation += 1;
        for (const handle of Array.from(this.handles)) {
            handle.dispose();
        }
    }

    private release(cueId: string): void {
        const count = this.active.get(cueId) ?? 0;
        if (count <= 1) {
            this.active.delete(cueId);
        } else {
            this.active.set(cueId, count - 1);
        }
    }
}
