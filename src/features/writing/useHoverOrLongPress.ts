import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
} from 'react';

const LONG_PRESS_MS = 500;
const SHOW_AFTER_LONG_PRESS_MS = 2000;

/** Whether to show a tooltip: while a mouse is over the element, or for a
 *  couple of seconds after a long press on a touch screen. A long press also
 *  swallows the click that follows it, so showing the tooltip doesn't
 *  trigger the button. */
export function useHoverOrLongPress() {
  const [isShown, setIsShown] = useState(false);
  const pressTimeout = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hideTimeout = useRef<ReturnType<typeof setTimeout>>(undefined);
  const wasLongPress = useRef(false);

  useEffect(
    () => () => {
      clearTimeout(pressTimeout.current);
      clearTimeout(hideTimeout.current);
    },
    [],
  );

  return {
    isShown,
    wasLongPress: () => {
      const longPress = wasLongPress.current;
      wasLongPress.current = false;
      return longPress;
    },
    handlers: {
      onPointerEnter: (event: PointerEvent) => {
        if (event.pointerType === 'mouse') setIsShown(true);
      },
      onPointerLeave: (event: PointerEvent) => {
        if (event.pointerType === 'mouse') setIsShown(false);
      },
      onPointerDown: (event: PointerEvent) => {
        wasLongPress.current = false;
        if (event.pointerType === 'mouse') return;
        clearTimeout(pressTimeout.current);
        pressTimeout.current = setTimeout(() => {
          wasLongPress.current = true;
          setIsShown(true);
          clearTimeout(hideTimeout.current);
          hideTimeout.current = setTimeout(
            () => setIsShown(false),
            SHOW_AFTER_LONG_PRESS_MS,
          );
        }, LONG_PRESS_MS);
      },
      onPointerUp: () => clearTimeout(pressTimeout.current),
      onPointerCancel: () => clearTimeout(pressTimeout.current),
      onContextMenu: (event: MouseEvent) => event.preventDefault(),
    },
  };
}
