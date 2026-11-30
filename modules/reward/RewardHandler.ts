import type { OperationResult } from '../../kernel/contracts/OperationResult';

export interface RewardGrant {
    readonly kind: string;
    readonly amount: number;
    readonly id?: string;
}

export interface RewardReservation {
    readonly kind: string;
    readonly data: unknown;
}

export interface RewardHandler {
    readonly kind: string;
    prepare(grant: RewardGrant): Promise<OperationResult<RewardReservation>>;
    commit(reservation: RewardReservation): Promise<OperationResult<void>>;
    rollback(reservation: RewardReservation): Promise<void>;
}
