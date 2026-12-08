import { useState } from 'react';
import { downloadCardsExport } from '../../services/exportCards';
import { DownloadIcon } from '../../ui/DownloadIcon';
import './ExportCardsButton.css';

export function ExportCardsButton() {
  const [failed, setFailed] = useState(false);

  async function exportCards() {
    setFailed(false);
    try {
      await downloadCardsExport();
    } catch (error) {
      console.error(error);
      setFailed(true);
    }
  }

  return (
    <>
      <button
        type="button"
        className="btn secondary export-cards-btn"
        aria-label="カードを書き出す"
        title="カードを書き出す"
        onClick={() => void exportCards()}
      >
        <DownloadIcon className="export-cards-icon" />
      </button>
      {failed && (
        <span role="alert" className="error small">
          書き出せませんでした。
        </span>
      )}
    </>
  );
}
