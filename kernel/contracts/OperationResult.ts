import { DomainError } from './DomainError';

export type OperationResult<T, E extends Error = DomainError> =
    | {
          readonly ok: true;
          readonly value: T;
      }
    | {
          readonly ok: false;
          readonly error: E;
      };

export function succeed<T>(value: T): OperationResult<T, never> {
    return {
        ok: true,
        value,
    };
}

export function fail<E extends Error>(error: E): OperationResult<never, E> {
    return {
        ok: false,
        error,
    };
}

export function isSuccess<T, E extends Error>(
    result: OperationResult<T, E>,
): result is Extract<OperationResult<T, E>, { readonly ok: true }> {
    return result.ok;
}

export function isFailure<T, E extends Error>(
    result: OperationResult<T, E>,
): result is Extract<OperationResult<T, E>, { readonly ok: false }> {
    return !result.ok;
}
