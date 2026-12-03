import './ImagePreviewList.css';
import { CardImage } from '../../ui/CardImage';
import { PasteImageButton } from './PasteImageButton';

export function ImagePreviewList({
  imageIds,
  onRemove,
  onAdd,
  onPasteImages,
  onPasteFailed,
}: {
  imageIds: string[];
  onRemove: (id: string) => void;
  onAdd: () => void;
  onPasteImages: (files: File[]) => void;
  onPasteFailed: (message: string) => void;
}) {
  return (
    <div className="image-preview-list">
      {imageIds.map((id) => (
        <div key={id} className="image-preview-item">
          <CardImage mediaId={id} />
          <button
            type="button"
            className="image-preview-remove"
            aria-label="画像を削除"
            onClick={() => onRemove(id)}
          >
            ✕
          </button>
        </div>
      ))}
      <button
        type="button"
        className="image-preview-add"
        onClick={onAdd}
        aria-label="画像を追加"
      >
        <span
          className="btn secondary icon add-card-btn image-preview-add-icon"
          aria-hidden="true"
        >
          +
        </span>
      </button>
      <PasteImageButton
        onPasteImages={onPasteImages}
        onPasteFailed={onPasteFailed}
      />
    </div>
  );
}
