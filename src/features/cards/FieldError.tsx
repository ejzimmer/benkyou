import type {
  GrammarValidationField,
  VocabularyValidationField,
} from '../../services/cards';

export type FormErrorField = VocabularyValidationField | GrammarValidationField;
export type FormError = { field: FormErrorField | null; message: string };

export function FieldError({
  err,
  field,
}: {
  err: FormError | null;
  field: FormErrorField;
}) {
  if (err?.field !== field) return null;
  return <p className="error">{err.message}</p>;
}
