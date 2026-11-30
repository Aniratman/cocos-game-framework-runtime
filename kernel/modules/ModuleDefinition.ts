import type { GameModule } from '../contracts/GameModule';

import type { ModuleManifest } from './ModuleManifest';

export interface ModuleDefinition {
    readonly manifest: ModuleManifest;
    readonly create: () => GameModule;
}

export type ModuleState = 'Created' | 'Installed' | 'Started' | 'Stopped' | 'Disposed';
