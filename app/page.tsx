'use client';
/**
 * The whole app runs in the browser, as before: the server only keeps the data (app/api).
 * It is not rendered on the server, because the store reads the browser's storage when it starts.
 */
import dynamic from 'next/dynamic';

const App = dynamic(() => import('../src/App').then((m) => m.App), { ssr: false });

export default function Page() {
  return <App />;
}
