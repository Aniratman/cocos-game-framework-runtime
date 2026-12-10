import type { AudioBackend, AudioPlayback } from '@framework/audio';
import { DomainError, fail, succeed } from '@framework/kernel';
import type { OperationResult } from '@framework/kernel';
import { AudioClip, AudioSource, isValid, Node } from 'cc';

import { CocosAssetScope } from './CocosAssetScope';
import type { AssetHandle } from './CocosAssetScope';
import type { CocosBundleLoader } from './CocosBundleLoader';

interface AudioClipRoute {
    readonly bundle: string;
    readonly path: string;
}

interface AudioSlot {
    readonly node: Node;
    readonly source: AudioSource;
    generation: symbol | null;
    stopPlayback: (() => void) | null;
}

/**
 * 基于固定 AudioSource 池的音频后端。
 *
 * 调用示例：`new CocosAudioBackend(rootNode, bundleLoader, 'common', 'audio/game')`。
 * 性能说明：AudioSource 在构造时一次性创建，播放时只复用槽位并缓存 AudioClip。
 */
export class CocosAudioBackend implements AudioBackend {
    private readonly slots: AudioSlot[] = [];
    private readonly assetScope: CocosAssetScope;
    private readonly clipCache = new Map<string, AssetHandle<AudioClip>>();
    private readonly pendingClips = new Map<
        string,
        Promise<OperationResult<AssetHandle<AudioClip>>>
    >();
    private disposed = false;
    private paused = false;

    public constructor(
        parent: Node,
        bundleLoader: CocosBundleLoader,
        private readonly routes: string | ReadonlyMap<string, AudioClipRoute>,
        private readonly resourceRoot = '',
        capacity = 8,
    ) {
        this.assetScope = new CocosAssetScope(bundleLoader);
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
        let clipResult: OperationResult<AssetHandle<AudioClip>>;
        try {
            clipResult = await this.loadClip(cueId);
        } catch (error: unknown) {
            this.releaseSlot(slot, generation);
            throw error;
        }
        if (this.disposed) {
            this.releaseSlot(slot, generation);
            return this.disposedFailure();
        }
        if (!clipResult.ok) {
            this.releaseSlot(slot, generation);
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
            this.releaseSlot(slot, generation);
            if (isValid(slot.node, true)) {
                slot.node.off(AudioSource.EventType.ENDED, onEnded);
                if (stop) {
                    slot.source.stop();
                }
                slot.source.clip = null;
            }
            resolveFinished?.();
        };
        const onEnded = (): void => finish(false);
        try {
            slot.stopPlayback = () => finish(true);
            slot.node.once(AudioSource.EventType.ENDED, onEnded);
            slot.source.clip = clipResult.value.asset;
            slot.source.loop = false;
            slot.source.volume = volume;
            if (!this.paused) {
                slot.source.play();
            }
        } catch (error: unknown) {
            slot.node.off(AudioSource.EventType.ENDED, onEnded);
            slot.source.clip = null;
            this.releaseSlot(slot, generation);
            throw error;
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

    private releaseSlot(slot: AudioSlot, generation: symbol): void {
        if (slot.generation !== generation) {
            return;
        }
        slot.generation = null;
        slot.stopPlayback = null;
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

    private loadClip(cueId: string): Promise<OperationResult<AssetHandle<AudioClip>>> {
        const cached = this.clipCache.get(cueId);
        if (cached !== undefined) {
            return Promise.resolve(succeed(cached));
        }
        const pending = this.pendingClips.get(cueId);
        if (pending !== undefined) {
            return pending;
        }

        const loading = this.acquireClip(cueId).finally(() => this.pendingClips.delete(cueId));
        this.pendingClips.set(cueId, loading);
        return loading;
    }

    private async acquireClip(cueId: string): Promise<OperationResult<AssetHandle<AudioClip>>> {
        const route =
            typeof this.routes === 'string'
                ? {
                      bundle: this.routes,
                      path: this.resourceRoot ? this.resourceRoot + '/' + cueId : cueId,
                  }
                : this.routes.get(cueId);
        if (route === undefined) {
            return fail(new DomainError(`Unknown audio cue: ${cueId}`, 'audio-cue-not-found'));
        }
        const loaded = await this.assetScope.acquire(route.bundle, route.path, AudioClip);
        if (this.disposed) {
            if (loaded.ok) {
                loaded.value.dispose();
            }
            return this.disposedFailure();
        }
        if (!loaded.ok) {
            const error = new DomainError(loaded.error.message, 'audio-clip-load-error');
            error.cause = loaded.error;
            return fail(error);
        }
        this.clipCache.set(cueId, loaded.value);
        return succeed(loaded.value);
    }

    public dispose(): void {
        if (this.disposed) {
            return;
        }
        this.disposed = true;
        for (const slot of this.slots) {
            slot.stopPlayback?.();
            if (isValid(slot.node, true)) {
                slot.node.destroy();
            }
        }
        this.slots.length = 0;
        this.assetScope.dispose();
        this.clipCache.clear();
        this.pendingClips.clear();
    }

    private disposedFailure(): OperationResult<never> {
        return fail(new DomainError('Audio backend has been disposed', 'audio-backend-disposed'));
    }
}
