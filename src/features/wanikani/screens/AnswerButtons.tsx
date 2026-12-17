import { IconButton } from '../components/IconButton';
import { ArrowIcon, PlusIcon, UndoIcon } from '../icons';

interface Props {
  isShowingAnswer: boolean;
  onRedo: () => void;
  addSynonym?: { isSaving: boolean; onAdd: () => void };
}

export function AnswerButtons({ isShowingAnswer, onRedo, addSynonym }: Props) {
  return (
    <>
      {isShowingAnswer && (
        <IconButton
          className="icon-btn typo"
          type="button"
          onClick={onRedo}
          label="Typo, redo"
        >
          <UndoIcon />
        </IconButton>
      )}
      {isShowingAnswer && addSynonym && (
        <IconButton
          className="icon-btn add-synonym"
          type="button"
          onClick={addSynonym.onAdd}
          isLoading={addSynonym.isSaving}
          label="Add as synonym"
        >
          <PlusIcon />
        </IconButton>
      )}
      <IconButton
        className="submit"
        type="submit"
        label={isShowingAnswer ? 'Next' : 'Submit'}
      >
        <ArrowIcon />
      </IconButton>
    </>
  );
}
