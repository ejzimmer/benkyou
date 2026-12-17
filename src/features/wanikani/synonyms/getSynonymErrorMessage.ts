import { ApiError } from '../api/errors';

export function getSynonymErrorMessage(error: unknown) {
  if (error instanceof ApiError && error.status === 403)
    return 'Token can’t edit synonyms';
  if (error instanceof ApiError && error.status === 422) return error.message;
  return 'Couldn’t save';
}
