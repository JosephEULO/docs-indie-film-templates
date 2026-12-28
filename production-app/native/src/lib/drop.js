// On a Mac a file can be dropped straight onto a part of the screen. On a phone or tablet this does nothing.
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

/** Put the ref it returns on the view that takes the file. `take` gets the first one, and then all of them. */
export function useDrop(on, take) {
  const spot = useRef(null); const latest = useRef(take); latest.current = take;
  useEffect(() => {
    const el = Platform.OS === 'web' && on ? spot.current : null; if (!el) return undefined;
    const over = (e) => e.preventDefault(); const letGo = (e) => { e.preventDefault(); if (e.dataTransfer.files[0]) latest.current(e.dataTransfer.files[0], [...e.dataTransfer.files]); };
    el.addEventListener('dragover', over); el.addEventListener('drop', letGo); return () => { el.removeEventListener('dragover', over); el.removeEventListener('drop', letGo); };
  }, [on]);
  return spot;
}
