import { useCallback, useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';

// Saves text shortly after typing stops, and at once on unmount, tab hide or page close.
// The pending value is tied to its id, so switching items never drops or misplaces it.
export const useDebouncedSave = (save, delay = 800) => {
  const saveRef = useRef(save);
  saveRef.current = save;
  const pending = useRef(null);
  const timer = useRef(null);

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const item = pending.current;
    pending.current = null;
    if (item) saveRef.current(item.id, item.value);
  }, []);

  const schedule = useCallback((id, value) => {
    if (pending.current && pending.current.id !== id) flush();
    pending.current = { id, value };
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, delay);
  }, [flush, delay]);

  useEffect(() => {
    // flushSync runs the state update and the effect that writes to IndexedDB before the page goes away.
    const flushNow = () => { if (pending.current) flushSync(flush); };
    const onHide = () => { if (document.visibilityState === 'hidden') flushNow(); };
    const onUnload = (event) => {
      if (!pending.current) return;
      flushNow();
      // The IndexedDB write is async: ask the user to wait instead of losing it.
      event.preventDefault();
      event.returnValue = '';
    };
    document.addEventListener('visibilitychange', onHide);
    // Sent before something reads every scene at once, such as find and replace.
    window.addEventListener('plotbunni-flush', flushNow);
    window.addEventListener('beforeunload', onUnload);
    // Browser Back unmounts the data store together with the editor: save while it is still there.
    window.addEventListener('popstate', flushNow, true);
    return () => {
      window.removeEventListener('popstate', flushNow, true);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('plotbunni-flush', flushNow);
      window.removeEventListener('beforeunload', onUnload);
      flush();
    };
  }, [flush]);

  return { schedule, flush };
};
