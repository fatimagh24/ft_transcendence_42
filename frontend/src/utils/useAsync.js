import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Runs an async loader and tracks it (GEN-16). One hook for every page and
 * panel, so loading, error and Retry look and behave the same everywhere.
 *
 * - `loading` is true from the first render until the first result lands, and
 *   again on every `retry`. Callers show a skeleton for it.
 * - `error` is the rejection; callers show `ErrorState` with `retry`.
 * - A result from a superseded run (deps changed, or retry pressed while a
 *   load was in flight) is dropped, so a slow first page never overwrites a
 *   fast second one.
 * - `setData` is for write-throughs: after a write the caller puts the
 *   server's answer in, without loading the list again.
 *
 * @template T
 * @param {() => Promise<T>} loader
 * @param {any[]} deps - re-runs when these change, like useEffect
 * @returns {{data: T|null, loading: boolean, error: Error|null, retry: () => void, setData: (next: T | ((prev: T|null) => T)) => void}}
 */
export default function useAsync(loader, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const runId = useRef(0);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const id = ++runId.current;
    setState((prev) => ({ data: prev.data, loading: true, error: null }));
    Promise.resolve()
      .then(loader)
      .then(
        (data) => {
          if (id === runId.current) setState({ data, loading: false, error: null });
        },
        (error) => {
          if (id === runId.current) setState((prev) => ({ data: prev.data, loading: false, error }));
        }
      );
    return () => {
      if (id === runId.current) runId.current++;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const setData = useCallback(
    (next) => setState((prev) => ({ ...prev, data: typeof next === 'function' ? next(prev.data) : next })),
    []
  );

  return { ...state, retry, setData };
}
