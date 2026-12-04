import { type BaseSyntheticEvent, useCallback, useEffect, useRef } from "react";

// The pause in the typing before the list is searched
const SEARCH_DELAY_MS = 500;

// The values of a search form: fields of text and of choices
const keyOf = (values: object) => JSON.stringify(values);

/**
 * Searches once the typing pauses: each change of `typed`, the values of
 * the search form, waits the delay again, and only values that differ from
 * the last ones searched are sent (FRS-20). `search` is the form's submit
 * (react-hook-form handleSubmit); the latest one is called.
 *
 * The values on arrival count as searched. The form submits through
 * `searchNow`, and tells a search made otherwise (its reset) with
 * `markSearched`, so that the pause does not send it a second time.
 */
export const useSearchAsTyped = <Values extends object, T>(
  typed: Values,
  search: (event?: BaseSyntheticEvent) => Promise<T>,
) => {
  const key = keyOf(typed);
  const searchedRef = useRef(key);
  const latestRef = useRef({ key, search });
  useEffect(() => {
    latestRef.current = { key, search };
  }, [key, search]);

  useEffect(() => {
    if (key === searchedRef.current) return;
    const timer = setTimeout(() => {
      // Submitted meanwhile: already searched
      if (key === searchedRef.current) return;
      searchedRef.current = key;
      void latestRef.current.search();
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [key]);

  const searchNow = useCallback((event?: BaseSyntheticEvent) => {
    searchedRef.current = latestRef.current.key;
    return latestRef.current.search(event);
  }, []);

  const markSearched = useCallback((values: Partial<Values>) => {
    searchedRef.current = keyOf(values);
  }, []);

  return { searchNow, markSearched };
};
