import './KanjiWarning.css';

/** "This answer needs kanji". */
export function KanjiWarning() {
  return (
    <div className="stack kanji-warning">
      <p className="error">この解答には漢字が必要です。</p>
    </div>
  );
}
