/** Open/closed state of a prompt's "show meaning/examples/images" disclosure. */
export type PromptExtrasState = {
  open: boolean;
  toggle: () => void;
  contentId: string;
};
