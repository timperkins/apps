'use client';

import { useEffect } from 'react';

// The board is plain DOM code (src/board/main.ts) that fills #app. It runs in the browser only,
// once: the module is cached, so a second effect run (React's dev mode) doesn't start it twice.
export default function Page() {
  useEffect(() => {
    void import('@/board/main');
  }, []);
  return <div id="app" />;
}
