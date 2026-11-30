import { RefObject, useLayoutEffect } from 'react';

const GRID_CELL = 8;
const ROW_SPACING = 24;
const COLUMN_SPACING = 8;

const countCells = (length: number, spacing: number) =>
  Math.ceil((length + spacing) / GRID_CELL);

function measureContentWidth(list: HTMLElement) {
  const { paddingInlineStart, paddingInlineEnd } = getComputedStyle(list);
  return (
    list.clientWidth -
    parseFloat(paddingInlineStart) -
    parseFloat(paddingInlineEnd)
  );
}

const readZoom = (plot: HTMLElement) =>
  parseFloat(plot.style.getPropertyValue('--zoom')) || 1;

/**
 * Sizes each plot's grid area to its plant, so short plants can fill the rows
 * beside a tall one, and shrinks any plant wider than the garden to fit.
 */
export function useGridSpans(
  listRef: RefObject<HTMLUListElement | null>,
  plantCount: number,
) {
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;

    const plots = [...list.children].filter(
      (plot): plot is HTMLElement => plot instanceof HTMLElement,
    );
    // A plant wider than the garden would otherwise add columns past its
    // edge, and the grid would place other plants out there.
    const sizePlots = () => {
      const gardenWidth = measureContentWidth(list);
      const maxColumns = Math.max(1, Math.floor(gardenWidth / GRID_CELL));
      plots.forEach((plot) => {
        const plant = plot.firstElementChild;
        if (!plant) return;
        const { width, height } = plant.getBoundingClientRect();
        const currentZoom = readZoom(plot);
        const zoom = Math.min(1, (gardenWidth * currentZoom) / width);
        const rescale = zoom / currentZoom;
        plot.style.setProperty('--zoom', String(zoom));
        plot.style.setProperty(
          '--columns',
          String(
            Math.min(countCells(width * rescale, COLUMN_SPACING), maxColumns),
          ),
        );
        plot.style.setProperty(
          '--rows',
          String(countCells(height * rescale, ROW_SPACING)),
        );
      });
    };
    sizePlots();

    const observer = new ResizeObserver(sizePlots);
    observer.observe(list);
    plots.forEach((plot) => {
      if (plot.firstElementChild) observer.observe(plot.firstElementChild);
    });
    return () => observer.disconnect();
  }, [listRef, plantCount]);
}
