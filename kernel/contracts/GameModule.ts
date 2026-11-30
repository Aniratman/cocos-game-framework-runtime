import type { ModuleContext } from './ModuleContext';

export interface GameModule {
    install(context: ModuleContext): Promise<void>;
    start(): Promise<void>;
    stop(): Promise<void>;
    dispose(): Promise<void>;
}
