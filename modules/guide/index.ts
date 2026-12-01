import { GuideModule } from './GuideModule';
import { GuideService } from './GuideService';

export function installGuide(service: GuideService): GuideModule {
    return new GuideModule(service);
}

export { GuideModule } from './GuideModule';
export { GuideService } from './GuideService';
export type { GuidePresenter } from './GuidePresenter';
export type { GuideServiceOptions } from './GuideService';
