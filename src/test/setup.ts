import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';

// jsdom's Blob/File don't implement `.arrayBuffer()` (real browsers do), but
// media hashing (mediaBlobDigest) relies on it. Polyfill via FileReader,
// which jsdom does support, so tests exercise the same code path as prod.
if (typeof Blob !== 'undefined' && !Blob.prototype.arrayBuffer) {
  Blob.prototype.arrayBuffer = function (this: Blob): Promise<ArrayBuffer> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(this);
    });
  };
}

// jsdom doesn't measure SVG paths or run the Web Animations API, which the
// handwritten 読み込み中 loading animation uses to draw its brush strokes.
if (typeof SVGElement !== 'undefined') {
  Object.assign(SVGElement.prototype, {
    getTotalLength: () => 0,
    getPointAtLength: () => ({ x: 0, y: 0 }),
  });
  Element.prototype.animate ??= function animate() {
    return { cancel() {} } as Animation;
  };
}

// jsdom has no modal dialogs.
HTMLDialogElement.prototype.showModal ??= function showModal(
  this: HTMLDialogElement,
) {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) {
  if (!this.open) return;
  this.open = false;
  this.dispatchEvent(new Event('close'));
};
