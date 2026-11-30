export interface GuidePresenter {
    showStep(stepId: string): Promise<void>;
    hideStep(stepId: string): Promise<void>;
}
