import { useCallback, useEffect, useRef, useState } from 'react';
import type { Entry, Kind } from '../core/entry';
import { entriesRepo, requestPersistentStorage } from '../data/entriesRepo';
import { DEFAULT_SETTINGS, getSettings, type Settings } from '../data/settings';
import { useLive } from '../data/useLive';
import { Ask } from './screens/Ask';
import { Done } from './screens/Done';
import { Home } from './screens/Home';
import { Soon } from './screens/Soon';

type Screen =
  | { name: 'home' }
  | { name: 'ask'; kind: Kind; run: number }
  | { name: 'done'; entry: Entry }
  | { name: 'log' }
  | { name: 'send' };

export function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'home' });
  const entries = useLive(() => entriesRepo.list());
  const settings = useLive<Settings>(() => getSettings()) ?? DEFAULT_SETTINGS;
  const backHandler = useRef<(() => boolean) | null>(null);
  const run = useRef(0);

  useEffect(() => {
    document.documentElement.dataset.text = settings.textSize;
  }, [settings.textSize]);

  useEffect(() => {
    void entriesRepo.flushPending().catch(() => {});
  }, []);

  // The phone's Back button / gesture: step back through questions, otherwise return Home.
  const go = useCallback((next: Screen) => {
    if (next.name !== 'home' && history.state?.inApp !== true) history.pushState({ inApp: true }, '');
    if (next.name === 'home' && history.state?.inApp === true) {
      history.back();
      return; // popstate below shows Home
    }
    setScreen(next);
  }, []);

  useEffect(() => {
    const onPop = () => {
      if (backHandler.current?.()) {
        history.pushState({ inApp: true }, '');
        return;
      }
      setScreen({ name: 'home' });
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const registerBack = useCallback((fn: (() => boolean) | null) => {
    backHandler.current = fn;
  }, []);

  const home = () => go({ name: 'home' });

  return (
    <main className="wrap">
      {screen.name === 'home' && (
        <Home
          entries={entries}
          name={settings.name}
          onRecord={(kind) => go({ name: 'ask', kind, run: ++run.current })}
          onLog={() => go({ name: 'log' })}
          onSend={() => go({ name: 'send' })}
        />
      )}
      {screen.name === 'ask' && (
        <Ask
          key={screen.run}
          kind={screen.kind}
          locations={settings.locations}
          causes={settings.causes}
          registerBack={registerBack}
          onCancel={home}
          onSave={async (input) => {
            const entry = await entriesRepo.create(input);
            void requestPersistentStorage();
            setScreen({ name: 'done', entry });
          }}
        />
      )}
      {screen.name === 'done' && <Done entry={screen.entry} onHome={home} />}
      {screen.name === 'log' && <Soon title="My log" onBack={home} />}
      {screen.name === 'send' && <Soon title="Send my log" onBack={home} />}
    </main>
  );
}
