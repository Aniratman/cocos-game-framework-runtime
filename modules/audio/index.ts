import { AudioModule } from './AudioModule';
import type { AudioService } from './AudioService';

export function installAudio(service: AudioService): AudioModule {
    return new AudioModule(service);
}

export { AudioHandle } from './AudioHandle';
export { AudioModule } from './AudioModule';
export { AudioService } from './AudioService';
export type { AudioBackend, AudioPlayback } from './AudioBackend';
export type { AudioCueConfig } from './AudioBus';
