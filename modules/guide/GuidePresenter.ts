import type { CancelToken } from '../../kernel/async';

export interface GuidePresenter {
    showStep(stepId: string, token?: CancelToken): Promise<void>;
    hideStep(stepId: string, token?: CancelToken): Promise<void>;
}
