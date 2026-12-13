import { useCallback, useEffect, useRef, useState } from 'react';
import type { Entry, Kind } from '../core/entry';
import type { KindFilter } from '../core/summary';
import { entriesRepo, requestPersistentStorage } from '../data/entriesRepo';
import { DEFAULT_CAUSES, DEFAULT_LOCATIONS } from '../core/entry';
import { applyRestore } from '../data/restore';
import { DEFAULT_SETTINGS, getSettingRows, getSettings, setSetting, type Settings } from '../data/settings';
import { useLive } from '../data/useLive';
import { Ask } from './screens/Ask';
import { Done } from './screens/Done';
import { Home } from './screens/Home';
import { Log } from './screens/Log';
import { Send } from './screens/Send';
import { Settings as SettingsScreen } from './screens/Settings';

type Screen =
  | { name: 'home' }
  | { name: 'ask'; kind: Kind; run: number }
  | { name: 'done'; entry: Entry }
  | { name: 'log'; notice?: string; run?: number }
  | { name: 'edit'; entry: Entry; run: number }
  | { name: 'send' }
  | { name: 'settings' };

export function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'home' });
  const entries = useLive(() => entriesRepo.list());
  const settings = useLive<Settings>(() => getSettings()) ?? DEFAULT_SETTINGS;
  const backHandler = useRef<(() => boolean) | null>(null);
  const run = useRef(0);
  const [logFilter, setLogFilter] = useState<KindFilter>('all');
  const current = useRef<Screen>(screen);
  current.current = screen;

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
      // Back from changing an entry returns to the log; everything else returns Home.
      if (current.current.name === 'edit') {
        history.pushState({ inApp: true }, '');
        setScreen({ name: 'log', run: ++run.current });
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
          onSettings={() => go({ name: 'settings' })}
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
      {screen.name === 'log' && (
        <Log
          key={screen.run}
          entries={entries}
          filter={logFilter}
          onFilter={setLogFilter}
          onBack={home}
          notice={screen.notice}
          onChange={(entry) => setScreen({ name: 'edit', entry, run: ++run.current })}
          onDelete={(ids) => (ids.length === 1 ? entriesRepo.softDelete(ids[0]) : entriesRepo.softDeleteMany(ids))}
          onUndo={(ids) => (ids.length === 1 ? entriesRepo.restore(ids[0]) : entriesRepo.restoreMany(ids))}
        />
      )}
      {screen.name === 'edit' && (
        <Ask
          key={screen.run}
          kind={screen.entry.kind}
          initial={screen.entry}
          locations={settings.locations}
          causes={settings.causes}
          registerBack={registerBack}
          onCancel={() => setScreen({ name: 'log', run: ++run.current })}
          onSave={async (input) => {
            await entriesRepo.update(screen.entry.id, input);
            setScreen({ name: 'log', notice: 'Changes saved.', run: ++run.current });
          }}
        />
      )}
      {screen.name === 'send' && (
        <Send
          entries={entries}
          name={settings.name}
          onName={(n) => void setSetting('name', n).catch(() => {})}
          sendTo={settings.sendTo}
          onSendTo={(email) => void setSetting('sendTo', email).catch(() => {})}
          onBack={home}
        />
      )}
      {screen.name === 'settings' && (
        <SettingsScreen
          settings={settings}
          entries={entries}
          onSet={(key, value) => void setSetting(key, value).catch(() => {})}
          onBack={home}
          defaults={{ locations: DEFAULT_LOCATIONS, causes: DEFAULT_CAUSES }}
          backup={{
            listAll: () => entriesRepo.listAll(),
            settingRows: getSettingRows,
            restore: applyRestore,
          }}
          onDeleteAll={(ids) => entriesRepo.softDeleteMany(ids)}
          onUndoDeleteAll={(ids) => entriesRepo.restoreMany(ids)}
        />
      )}
    </main>
  );
}
