import type { Ref, RefCallback } from "react";

// @iminovart/ui merge-refs

/** Склеивает свой ref компонента и ref снаружи. Работает с React 18 и 19. */
export function mergeRefs<T>(...refs: (Ref<T> | undefined)[]): RefCallback<T> {
  return (node) => {
    for (const ref of refs) {
      if (typeof ref === "function") ref(node);
      // В типах React 18 RefObject.current только для чтения, хотя присваивать можно.
      else if (ref) (ref as { current: T | null }).current = node;
    }
  };
}
