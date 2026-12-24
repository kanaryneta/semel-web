import { useEffect } from 'react';
import { useStore } from './store';
import { Banner } from './components/Banner';
import { IdleGuard } from './components/IdleGuard';
import { Login } from './components/Login';
import { Shell } from './components/Shell';

export function App() {
  const s = useStore();

  // text size control
  useEffect(() => { document.documentElement.style.setProperty('--scale', String(s.data.scale)); }, [s.data.scale]);
  // light / dark display: 'auto' or unset follows the device (styles.css reads data-theme)
  useEffect(() => {
    const el = document.documentElement;
    if (s.data.theme === 'light' || s.data.theme === 'dark') el.dataset.theme = s.data.theme; else delete el.dataset.theme;
  }, [s.data.theme]);

  useEffect(() => {
    const tick = setInterval(() => {
      // 1.7: the school year moves up by itself, even with the app open
      s.catchUp();
      // and what the day itself brings to the bell (the deadline getting close)
      s.watchBell();
    }, 30_000);
    return () => clearInterval(tick);
  }, [s]);

  // on the server: is this browser already signed in?
  useEffect(() => { void s.boot(); }, [s]);

  return (
    <>
      {s.booting ? <main className="login wrap"><p className="muted" role="status">טוען…</p></main> : s.ui.user ? <Shell /> : <Login />}
      {!s.booting && s.ui.user && <IdleGuard />}
      <Banner />
    </>
  );
}
