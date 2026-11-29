import './LoadingScreen.css';
import { LoadingMessage } from './LoadingMessage';

export function LoadingScreen() {
  return (
    <div className="loading-screen" role="status">
      <LoadingMessage />
      <span className="sr-only">読み込み中</span>
    </div>
  );
}
