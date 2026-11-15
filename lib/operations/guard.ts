import { StoreError } from '../infrastructure/store/types';

export function requireCondition(condition: unknown, message: string, status = 400): asserts condition {
  if (!condition) throw new StoreError(message, status);
}
