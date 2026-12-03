import { useEffect, useRef, type CSSProperties } from 'react';

type TypingAnswerInputProps = {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  focusKey: string;
  autoComplete?: string;
  className?: string;
  style?: CSSProperties;
  ariaLabel?: string;
  autoFocus?: boolean;
};

function isTouchPrimaryDevice() {
  if (typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(hover: none) and (pointer: coarse)').matches;
}

export function TypingAnswerInput({
  value,
  onChange,
  onSubmit,
  focusKey,
  autoComplete,
  className,
  style,
  ariaLabel,
  autoFocus = true,
}: TypingAnswerInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const input = inputRef.current;
    if (!autoFocus || !input || isTouchPrimaryDevice()) return;
    input.focus({ preventScroll: true });
  }, [autoFocus, focusKey]);

  return (
    <input
      ref={inputRef}
      className={className ? `input ${className}` : 'input'}
      style={style}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onFocus={(e) => {
        e.target.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return;
        if (e.nativeEvent.isComposing) return;
        e.preventDefault();
        onSubmit();
      }}
      autoComplete={autoComplete}
      aria-label={ariaLabel}
    />
  );
}
