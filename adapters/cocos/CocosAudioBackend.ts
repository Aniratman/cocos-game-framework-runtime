import type { AudioBackend, AudioPlayback } from '@framework/audio';
import { DomainError, fail, succeed } from '@framework/kernel';
import type { OperationResult } from '@framework/kernel';
import { AudioClip, AudioSource, Node, resources } from 'cc';

interface AudioSlot {
    readonly node: Node;
    readonly source: AudioSource;
    generation: symbol | null;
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
    private paused = false;

    public constructor(
        parent: Node,
        private readonly resourceRoot: string,
        capacity = 8,
    ) {
        for (let index = 0; index < capacity; index += 1) {
            const node = new Node(`AudioSource-${index}`);
            parent.addChild(node);
            const source = node.addComponent(AudioSource);
            source.playOnAwake = false;
            this.slots.push({
                node,
                source,
                generation: null,
            });
        }
    }

    public async play(cueId: string, volume: number): Promise<OperationResult<AudioPlayback>> {
        const slot = this.slots.find((candidate) => candidate.generation === null);
        if (slot === undefined) {
            return fail(
                new DomainError(`No audio source available for ${cueId}`, 'audio-pool-full'),
            );
        }

        const generation = Symbol();
        slot.generation = generation;
        const clipResult = await this.loadClip(cueId);
        if (!clipResult.ok) {
            slot.generation = null;
            return clipResult;
        }

        let resolveFinished: (() => void) | undefined;
        const finished = new Promise<void>((resolve) => {
            resolveFinished = resolve;
        });
        const finish = (stop: boolean): void => {
            if (slot.generation !== generation) {
                return;
            }
            slot.generation = null;
            slot.node.off(AudioSource.EventType.ENDED, onEnded);
            if (stop) {
                slot.source.stop();
            }
            slot.source.clip = null;
            resolveFinished?.();
        };
        const onEnded = (): void => finish(false);
        slot.node.once(AudioSource.EventType.ENDED, onEnded);
        slot.source.clip = clipResult.value;
        slot.source.loop = false;
        slot.source.volume = volume;
        if (!this.paused) {
            slot.source.play();
        }

        return succeed({
            finished,
            stop: () => finish(true),
            setVolume: (nextVolume: number) => {
                if (slot.generation === generation) {
                    slot.source.volume = Math.min(1, Math.max(0, nextVolume));
                }
            },
        });
    }

    public pauseAll(): void {
        if (this.paused) {
            return;
        }
        this.paused = true;
        for (const slot of this.slots) {
            if (slot.source.clip !== null) {
                slot.source.pause();
            }
        }
    }

    public resumeAll(): void {
        if (!this.paused) {
            return;
        }
        this.paused = false;
        for (const slot of this.slots) {
            if (slot.source.clip !== null) {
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
        return new Promise<AudioClip>((resolve, reject) => {
            resources.load(path, AudioClip, (error, clip) => {
                if (error) {
                    reject(error);
                    return;
                }
                resolve(clip);
            });
        })
            .then((clip) => {
                this.clipCache.set(cueId, clip);
                return succeed(clip);
            })
            .catch((error: unknown) => {
                const message = error instanceof Error ? error.message : String(error);
                return fail(
                    new DomainError(
                        `Audio clip load failed: ${path}; ${message}`,
                        'audio-clip-load-error',
                    ),
                );
            });
    }
}
