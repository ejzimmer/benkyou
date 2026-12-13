import { PlaneIcon } from '../../ui/PlaneIcon';
import { useIsOnline } from '../../ui/useIsOnline';
import {
  type FlightPreparation,
  usePrepareForFlight,
} from './usePrepareForFlight';
import './FlightDownloadButton.css';

const timeFormatter = new Intl.DateTimeFormat(undefined, {
  hour: 'numeric',
  minute: '2-digit',
});

function describePreparation(preparation: FlightPreparation) {
  switch (preparation.state) {
    case 'not-prepared':
      return 'Download for the flight';
    case 'preparing':
      return 'Downloading for the flight…';
    case 'prepared':
      return `Ready to fly, downloaded at ${timeFormatter.format(preparation.preparedAt.toPlainDateTime())}`;
    case 'failed':
      return `Couldn't download ${preparation.failedParts.join(' or ')}`;
  }
}

export function FlightDownloadButton() {
  const { preparation, prepareForFlight } = usePrepareForFlight();
  const isOnline = useIsOnline();
  const description = describePreparation(preparation);

  return (
    <button
      type="button"
      className="tab-bar-action flight-download"
      data-state={preparation.state}
      aria-label={description}
      title={isOnline ? description : `${description} (offline)`}
      disabled={!isOnline || preparation.state === 'preparing'}
      onClick={() => void prepareForFlight()}
    >
      <PlaneIcon className="tab-bar-icon" />
      {preparation.state === 'preparing' && (
        <span
          className="import-spinner flight-download-spinner"
          aria-hidden="true"
        />
      )}
    </button>
  );
}
