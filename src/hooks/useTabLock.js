import { useEffect, useState } from 'react';
import { v4 as uuid } from 'uuid';

const PAGE_ID = uuid();
// shortcut: a tab that takes longer than this to answer (very busy, or suspended) is missed.
const WAIT = 300;

// A novel is saved as a whole, so only one tab may have it open: 'checking', 'mine' or 'blocked'.
export const useTabLock = (novelId, attempt) => {
  const [state, setState] = useState({ key: null, value: 'checking' });
  const key = `${novelId}:${attempt}`;

  useEffect(() => {
    if (!novelId) return undefined;
    // BroadcastChannel also works over plain http on a local network, unlike navigator.locks.
    const channel = new BroadcastChannel('plotbunni-tabs');
    const send = (type) => channel.postMessage({ type, novelId, from: PAGE_ID });
    let value = 'checking';
    let timer;
    const settle = (next) => {
      clearTimeout(timer);
      value = next;
      setState({ key: `${novelId}:${attempt}`, value });
    };
    channel.onmessage = ({ data }) => {
      if (data.novelId !== novelId || data.from === PAGE_ID) return;
      if (data.type === 'held') {
        if (value === 'checking') settle('blocked');
      } else if (value === 'mine') {
        send('held');
      } else if (value === 'checking') {
        // Both are opening at once: the lower id wins. The other may not have heard us yet.
        if (data.from < PAGE_ID) settle('blocked');
        else send('ask');
      }
    };
    send('ask');
    timer = setTimeout(() => settle('mine'), WAIT);
    return () => {
      clearTimeout(timer);
      channel.close();
    };
  }, [novelId, attempt]);

  return state.key === key ? state.value : 'checking';
};
