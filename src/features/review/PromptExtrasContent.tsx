import type { ReactNode } from 'react';
import type { PromptExtrasState } from './PromptExtrasState';
import './PromptExtrasContent.css';

export function PromptExtrasContent({
  extras,
  children,
}: {
  extras: PromptExtrasState;
  children: ReactNode;
}) {
  return (
    <div
      id={extras.contentId}
      className={`prompt-extras${extras.open ? ' is-open' : ''}`}
      aria-hidden={!extras.open}
    >
      <div className="prompt-extras-content stack">{children}</div>
    </div>
  );
}
