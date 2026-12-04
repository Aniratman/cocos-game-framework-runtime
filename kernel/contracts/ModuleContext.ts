import type { AsyncTaskManager } from '../async';
import type { EventBus } from '../events/EventBus';
import type { FixedStepScheduler } from '../scheduling/FixedStepScheduler';

export interface ModuleContext {
    readonly runtimeVersion: string;
    readonly events: EventBus<Record<string, object>>;
    readonly scheduler: FixedStepScheduler;
    readonly asyncTasks?: AsyncTaskManager;
}
