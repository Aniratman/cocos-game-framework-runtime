import { InputModule } from './InputModule';
import type { InputService } from './InputService';

export function installInput(service: InputService): InputModule {
    return new InputModule(service);
}

export { InputModule } from './InputModule';
export { InputService } from './InputService';
export type { InputActionValue, InputVector } from './InputSnapshot';
export type { InputSource } from './InputSource';
