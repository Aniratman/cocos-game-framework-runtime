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
    /** A failed prepare must release resources for which it returns no reservation. */
    prepare(grant: RewardGrant): Promise<OperationResult<RewardReservation>>;
    /** An unsuccessful commit must leave no grant applied. */
    commit(reservation: RewardReservation): Promise<OperationResult<void>>;
    /** Reverts a successful commit. */
    rollback(reservation: RewardReservation): Promise<void>;
    /** Releases a prepared reservation that was not committed. Required if prepare holds resources. */
    release?(reservation: RewardReservation): Promise<void>;
}
