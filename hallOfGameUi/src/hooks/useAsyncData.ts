import { useCallback, useEffect, useRef, useState } from 'react';

interface AsyncState<T> {
  data: T;
  error: string | null;
  settledKey: string | null;
}

export function useAsyncData<T>(
  queryKey: string,
  fetcher: () => Promise<T>,
  initialValue: T
) {
  const [reloadCount, setReloadCount] = useState(0);
  const activeKey = `${queryKey}::${reloadCount}`;

  const [state, setState] = useState<AsyncState<T>>({
    data: initialValue,
    error: null,
    settledKey: null,
  });

  const latestFetcherRef = useRef(fetcher);
  useEffect(() => {
    latestFetcherRef.current = fetcher;
  });

  useEffect(() => {
    let cancelled = false;

    latestFetcherRef
      .current()
      .then((result) => {
        if (!cancelled) {
          setState({
            data: result,
            error: null,
            settledKey: activeKey,
          });
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setState((prev) => ({
            ...prev,
            error: err instanceof Error ? err.message : 'Daten konnten nicht geladen werden.',
            settledKey: activeKey,
          }));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeKey]);

  const reload = useCallback(() => {
    setReloadCount((c) => c + 1);
  }, []);

  const setData = useCallback((next: T) => {
    setState((prev) => ({
      ...prev,
      data: next,
    }));
  }, []);

  const loading = state.settledKey !== activeKey;

  return {
    data: state.data,
    setData,
    loading,
    error: state.error,
    reload,
  };
}
