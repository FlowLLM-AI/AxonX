import { useCallback, useRef } from "react";
import { useAsyncResource } from "../../shared/hooks/useAsyncResource";
import { useRefresh } from "../../shared/hooks/useRefresh";
import {
  latestBooks,
  bookSummaries,
  type Selection,
  type BookIndex,
} from "./rollingBooks";

export function useRollingIndex(target?: string, enabled = true) {
  const checked = useRef(0);
  const previous = useRef<{ target?: string; index: BookIndex } | null>(null);
  const load = useCallback(
    async (signal: AbortSignal) => {
      if (!enabled) return null;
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
    [target, enabled],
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
  useRefresh(refresh, enabled);
  return resource;
}

export function useRollingTable(
  index: BookIndex | null,
  selection?: Selection,
  target?: string,
) {
  const { pool, ema_percent: ema } = selection ?? index?.default ?? {};
  return useAsyncResource(
    useCallback(
      async (signal: AbortSignal) =>
        index && pool && ema !== undefined
          ? bookSummaries(index, pool, ema, { signal, target })
          : null,
      [index, pool, ema, target],
    ),
  );
}
