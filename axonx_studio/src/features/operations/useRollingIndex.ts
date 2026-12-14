import { useCallback, useRef } from "react";
import { useAsyncResource } from "../../shared/hooks/useAsyncResource";
import { useRefresh } from "../../shared/hooks/useRefresh";
import { latestBooks, type BookIndex } from "./rollingBooks";

export function useRollingIndex(target?: string) {
  const checked = useRef(0);
  const previous = useRef<{ target?: string; index: BookIndex } | null>(null);
  const load = useCallback(
    async (signal: AbortSignal) => {
      const index = await latestBooks({ target, signal });
      if (signal.aborted) return null;
      const last = previous.current;
      if (
        last &&
        last.target === target &&
        last.index.version === index?.version
      )
        return last.index;
      previous.current = index ? { target, index } : null;
      return index;
    },
    [target],
  );
  const resource = useAsyncResource(load);
  const { reload } = resource;
  const refresh = useCallback(
    async (signal: AbortSignal) => {
      if (Date.now() - checked.current < 60000) return;
      checked.current = Date.now();
      await reload(signal);
    },
    [reload],
  );
  useRefresh(refresh);
  return resource;
}
