import type { Dispatch, ReactNode, RefObject, SetStateAction } from 'react';
import type { FormError, FormErrorField } from './FieldError';

/** The card form's error state, as each field set needs it. */
export type CardFormErrors = {
  err: FormError | null;
  inputClass: (field: FormErrorField) => string;
  clearField: (...fields: FormErrorField[]) => void;
};

/** Image actions shared by both card kinds' field sets. */
export type CardFormImages = {
  onRemove: (id: string) => void;
  onAdd: () => void;
  onPaste: (files: File[]) => void;
  onPasteFailed: (message: string) => void;
};

export type CardFieldsProps<Content> = {
  content: Content;
  setContent: Dispatch<SetStateAction<Content>>;
  errors: CardFormErrors;
  firstFieldRef: RefObject<HTMLInputElement | null>;
  duplicateWarning: ReactNode;
  furiganaDraft: string;
  setFuriganaDraft: (text: string) => void;
  images: CardFormImages;
};
