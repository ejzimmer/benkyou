import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../lib/db/schema';
import { resetDatabase } from '../test/db';
import { CardImage } from './CardImage';

const downloadImageNow = vi.fn();
vi.mock('../services/media', () => ({
  downloadImageNow: (...args: unknown[]) => downloadImageNow(...args),
}));

let mockAuth: { user: { uid: string } | null; offlineOnly: boolean } = {
  user: { uid: 'u1' },
  offlineOnly: false,
};
vi.mock('../lib/auth/AuthContext', () => ({
  useAuth: () => mockAuth,
}));

function saveImageOnDevice() {
  return db.media.put({
    id: 'm1',
    blob: new Blob(['image'], { type: 'image/png' }),
    mimeType: 'image/png',
    updatedAt: 1,
  });
}

describe('CardImage', () => {
  beforeEach(async () => {
    await resetDatabase();
    downloadImageNow.mockReset();
    downloadImageNow.mockResolvedValue('missing');
    mockAuth = { user: { uid: 'u1' }, offlineOnly: false };
    // jsdom has no object URLs.
    URL.createObjectURL = vi.fn(() => 'blob:m1');
    URL.revokeObjectURL = vi.fn();
  });

  describe('when the image is on this device', () => {
    it('shows it', async () => {
      await saveImageOnDevice();
      const { container } = render(<CardImage mediaId="m1" />);

      await waitFor(() => {
        expect(container.querySelector('img')).toHaveAttribute(
          'src',
          'blob:m1',
        );
      });
    });
  });

  describe('when the image is not on this device', () => {
    it('downloads it and shows it', async () => {
      downloadImageNow.mockImplementation(async () => {
        await saveImageOnDevice();
        return 'downloaded';
      });
      const { container } = render(<CardImage mediaId="m1" />);

      await waitFor(() => {
        expect(container.querySelector('img')).toHaveAttribute(
          'src',
          'blob:m1',
        );
      });
      expect(downloadImageNow).toHaveBeenCalledWith('m1', mockAuth.user);
    });

    it('shows it once the background sync saves it', async () => {
      downloadImageNow.mockReturnValue(new Promise(() => {}));
      const { container } = render(<CardImage mediaId="m1" />);
      expect(screen.getByText('読み込み中…')).toBeInTheDocument();

      await saveImageOnDevice();

      await waitFor(() => {
        expect(container.querySelector('img')).toHaveAttribute(
          'src',
          'blob:m1',
        );
      });
    });

    describe('and the cloud does not have it', () => {
      it('says so, with a button to try again', async () => {
        render(<CardImage mediaId="m1" />);

        expect(
          await screen.findByText('画像が見つかりません'),
        ).toBeInTheDocument();
        expect(
          screen.getByRole('button', { name: '画像を同期' }),
        ).toBeInTheDocument();
      });

      it('shows the image once trying again finds it', async () => {
        const user = userEvent.setup();
        const { container } = render(<CardImage mediaId="m1" />);
        const button = await screen.findByRole('button', {
          name: '画像を同期',
        });

        downloadImageNow.mockImplementation(async () => {
          await saveImageOnDevice();
          return 'downloaded';
        });
        await user.click(button);

        await waitFor(() => {
          expect(container.querySelector('img')).toHaveAttribute(
            'src',
            'blob:m1',
          );
        });
      });
    });

    describe('and the cloud recently did not have it', () => {
      it('says so without asking the cloud again', async () => {
        await db.missingImages.put({
          mediaId: 'm1',
          checkedAt: Temporal.Now.instant().epochMilliseconds,
        });
        render(<CardImage mediaId="m1" />);

        expect(
          await screen.findByRole('button', { name: '画像を同期' }),
        ).toBeInTheDocument();
        expect(downloadImageNow).not.toHaveBeenCalled();
      });
    });

    describe('when offline-only', () => {
      it('says it is missing without trying to download it', async () => {
        mockAuth = { user: null, offlineOnly: true };
        render(<CardImage mediaId="m1" />);

        expect(
          await screen.findByText('画像が見つかりません'),
        ).toBeInTheDocument();
        expect(downloadImageNow).not.toHaveBeenCalled();
      });
    });
  });
});
