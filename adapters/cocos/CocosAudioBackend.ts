import type { AudioBackend, AudioPlayback } from '@framework/audio';
import { DomainError, fail, succeed } from '@framework/kernel';
import type { OperationResult } from '@framework/kernel';
import { AudioClip, AudioSource, Node, resources } from 'cc';

interface AudioSlot {
    readonly source: AudioSource;
    busy: boolean;
}

/**
 * 基于固定 AudioSource 池的音频后端。
 *
 * 调用示例：`new CocosAudioBackend(rootNode, 'audio/game')`。
 * 性能说明：AudioSource 在构造时一次性创建，播放时只复用槽位并缓存 AudioClip。
 */
export class CocosAudioBackend implements AudioBackend {
    private readonly slots: AudioSlot[] = [];
    private readonly clipCache = new Map<string, AudioClip>();

    public constructor(
        parent: Node,
        private readonly resourceRoot: string,
        capacity = 8,
    ) {
        for (let index = 0; index < capacity; index += 1) {
            const node = new Node(`AudioSource-${index}`);
            parent.addChild(node);
            const source = node.addComponent(AudioSource);
            this.slots.push({
                source,
                busy: false,
            });
        }
    }

    public async play(cueId: string, volume: number): Promise<OperationResult<AudioPlayback>> {
        const slot = this.slots.find((candidate) => !candidate.busy);
        if (slot === undefined) {
            return fail(
                new DomainError(`No audio source available for ${cueId}`, 'audio-pool-full'),
            );
        }

        const clipResult = await this.loadClip(cueId);
        if (!clipResult.ok) {
            return clipResult;
        }

        slot.busy = true;
        slot.source.clip = clipResult.value;
        slot.source.loop = false;
        slot.source.volume = volume;
        slot.source.play();

        return succeed({
            stop: () => {
                slot.source.stop();
                slot.source.clip = null;
                slot.busy = false;
            },
            setVolume: (nextVolume: number) => {
                slot.source.volume = Math.min(1, Math.max(0, nextVolume));
            },
        });
    }

    public pauseAll(): void {
        for (const slot of this.slots) {
            slot.source.pause();
        }
    }

    public resumeAll(): void {
        for (const slot of this.slots) {
            if (slot.busy) {
                slot.source.play();
            }
        }
    }

    private loadClip(cueId: string): Promise<OperationResult<AudioClip>> {
        const cached = this.clipCache.get(cueId);
        if (cached !== undefined) {
            return Promise.resolve(succeed(cached));
        }

        const path = `${this.resourceRoot}/${cueId}`;
        return new Promise((resolve) => {
            resources.load(path, AudioClip, (error, clip) => {
                if (error !== null && error !== undefined) {
                    resolve(
                        fail(
                            new DomainError(
                                `Audio clip load failed: ${path}; ${error.message}`,
                                'audio-clip-load-error',
                            ),
                        ),
                    );
                    return;
                }

                this.clipCache.set(cueId, clip);
                resolve(succeed(clip));
            });
        });
    }
}
