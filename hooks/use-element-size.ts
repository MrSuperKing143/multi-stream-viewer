import { type RefObject, useLayoutEffect, useState } from "react";

import type { Size } from "@/types/viewer";

/**
 * Tracks an element's size in whole pixels, null until it has been measured.
 * Scrollbars are included, so that showing one never changes the size.
 */
export function useElementSize(ref: RefObject<HTMLElement | null>): Size | null {
  const [size, setSize] = useState<Size | null>(null);

  useLayoutEffect(() => {
    const element = ref.current;

    if (!element) {
      return;
    }

    const observer = new ResizeObserver(() => {
      const next = { width: element.offsetWidth, height: element.offsetHeight };

      if (next.width > 0 && next.height > 0) {
        setSize((current) =>
          current?.width === next.width && current.height === next.height ? current : next,
        );
      }
    });

    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);

  return size;
}
