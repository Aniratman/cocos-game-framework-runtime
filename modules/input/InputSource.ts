import type { Disposable } from '../../kernel/contracts/Disposable';

export interface InputSource {
    start(): Disposable;
}
