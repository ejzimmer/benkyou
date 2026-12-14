import type { CorrectionTag } from '../../domain/writing';
import { TagIcon } from '../../ui/TagIcon';

const MAX_SUGGESTIONS = 5;

type CorrectionTagInputProps = {
  value: string;
  tags: CorrectionTag[];
  onChange: (tag: string) => void;
  onBlur?: () => void;
};

export function CorrectionTagInput({
  value,
  tags,
  onChange,
  onBlur,
}: CorrectionTagInputProps) {
  const typed = value.trim().toLowerCase();
  const suggestions = tags
    .map(({ tag }) => tag)
    .filter((tag) => tag !== value && tag.toLowerCase().includes(typed))
    .slice(0, MAX_SUGGESTIONS);

  return (
    <>
      <label className="correction-tag-field">
        <TagIcon className="correction-tag-icon" />
        <input
          aria-label="What went wrong"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
        />
      </label>
      {suggestions.length > 0 && (
        <ul className="correction-tag-suggestions" aria-label="Earlier tags">
          {suggestions.map((tag) => (
            <li key={tag}>
              <button
                type="button"
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => onChange(tag)}
              >
                {tag}
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
