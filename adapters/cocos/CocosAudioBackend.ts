import type { AudioBackend, AudioPlayback } from '@framework/audio';
import { DomainError, fail, succeed } from '@framework/kernel';
import type { OperationResult } from '@framework/kernel';
import { AudioClip, AudioSource, Node } from 'cc';

import type { CocosBundleLease, CocosBundleLoader } from './CocosBundleLoader';

interface AudioSlot {
    readonly node: Node;
    readonly source: AudioSource;
    generation: symbol | null;
    stopPlayback: (() => void) | null;
}

/**
 * 基于固定 AudioSource 池的音频后端。
 *
 * 调用示例：`new CocosAudioBackend(rootNode, bundles, 'common', 'audio/game')`。
 * 性能说明：AudioSource 在构造时一次性创建，播放时只复用槽位并缓存 AudioClip。
 */
export class CocosAudioBackend implements AudioBackend {
    private readonly slots: AudioSlot[] = [];
    private readonly clipCache = new Map<string, { clip: AudioClip; lease: CocosBundleLease }>();
    private readonly pendingClips = new Map<string, Promise<OperationResult<AudioClip>>>();
    private disposed = false;
    private paused = false;

    public constructor(
        parent: Node,
        private readonly bundles: CocosBundleLoader,
        private readonly bundleName: string,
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
                stopPlayback: null,
            });
        }
    }

    public async play(cueId: string, volume: number): Promise<OperationResult<AudioPlayback>> {
        if (this.disposed) {
            return this.disposedFailure();
        }
        const slot = this.slots.find((candidate) => candidate.generation === null);
        if (slot === undefined) {
            return fail(
                new DomainError(`No audio source available for ${cueId}`, 'audio-pool-full'),
            );
        }

        const generation = Symbol();
        slot.generation = generation;
        const clipResult = await this.loadClip(cueId);
        if (this.disposed) {
            return this.disposedFailure();
        }
        if (!clipResult.ok) {
            slot.generation = null;
            slot.stopPlayback = null;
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
        slot.stopPlayback = () => finish(true);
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
            return Promise.resolve(succeed(cached.clip));
        }
        const pending = this.pendingClips.get(cueId);
        if (pending !== undefined) {
            return pending;
        }

        const loading = this.acquireClip(cueId).finally(() => this.pendingClips.delete(cueId));
        this.pendingClips.set(cueId, loading);
        return loading;
    }

    private async acquireClip(cueId: string): Promise<OperationResult<AudioClip>> {
        const acquired = await this.bundles.acquire(this.bundleName);
        if (!acquired.ok) {
            return acquired;
        }
        const lease = acquired.value;
        let retained = false;
        try {
            if (this.disposed) {
                return this.disposedFailure();
            }
            const path = this.resourceRoot.length === 0 ? cueId : this.resourceRoot + '/' + cueId;
            const result = await this.bundles.loadAsset(lease.bundle, path, AudioClip);
            if (this.disposed) {
                return this.disposedFailure();
            }
            if (!result.ok) {
                const error = new DomainError(result.error.message, 'audio-clip-load-error');
                error.cause = result.error;
                return fail(error);
            }
            const clip = result.value;
            clip.addRef();
            this.clipCache.set(cueId, { clip, lease });
            retained = true;
            return succeed(clip);
        } finally {
            if (!retained) {
                lease.dispose();
            }
        }
    }

    public dispose(): void {
        if (this.disposed) {
            return;
        }
        this.disposed = true;
        for (const slot of this.slots) {
            slot.stopPlayback?.();
            slot.node.destroy();
        }
        this.slots.length = 0;
        for (const { clip, lease } of this.clipCache.values()) {
            clip.decRef();
            lease.dispose();
        }
        this.clipCache.clear();
        this.pendingClips.clear();
    }

    private disposedFailure(): OperationResult<never> {
        return fail(new DomainError('Audio backend has been disposed', 'audio-backend-disposed'));
    }
}
