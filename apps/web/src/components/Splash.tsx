import { useLayoutEffect } from 'react';

let holders = 0;

/** The loading screen drawn in index.html stays while at least one <Splash> is on the page. */
export function releaseSplash(): void {
  // Checked after the whole update, so going from one waiting state to the next does not blink.
  queueMicrotask(() => {
    document.getElementById('splash')?.classList.toggle('is-done', holders === 0);
  });
}

export function Splash() {
  useLayoutEffect(() => {
    holders += 1;
    releaseSplash();
    return () => {
      holders -= 1;
      releaseSplash();
    };
  }, []);
  return <div role="status" aria-label="CarLog" aria-busy="true" />;
}
