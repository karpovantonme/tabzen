import React, { useEffect, useState, useCallback } from 'react';
import useStore from './store/useStore';
import Sidebar from './components/Sidebar';
import Topbar from './components/Topbar';
import NowView from './components/NowView';
import StatsView from './components/StatsView';
import ArchiveView from './components/ArchiveView';
import CommandPalette from './components/CommandPalette';

const TOAST_ACCENT = {
  error: 'border-l-rose-accent',
  warn: 'border-l-warm',
  info: 'border-l-space-teal',
};

function Toast() {
  const toast = useStore((s) => s.toast);
  if (!toast) return null;
  const accent = TOAST_ACCENT[toast.type] || TOAST_ACCENT.info;
  return (
    <div
      role="status"
      className={`fixed bottom-6 right-6 z-[9999] px-4 py-2.5 rounded-xl bg-canvas-elevated border border-white/[0.08] border-l-2 ${accent} shadow-xl text-sm text-txt-primary animate-fade-in max-w-xs`}
    >
      {toast.message}
    </div>
  );
}

export default function App() {
  const hydrate = useStore((s) => s.hydrate);
  const loadOpenTabs = useStore((s) => s.loadOpenTabs);
  const hydrated = useStore((s) => s.hydrated);
  const setActiveSpace = useStore((s) => s.setActiveSpace);
  const activeView = useStore((s) => s.activeView);
  const theme = useStore((s) => s.settings.theme || 'warm-dark');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandSessionId, setExpandSessionId] = useState(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    hydrate();
    loadOpenTabs();

    const isChromeExt = typeof chrome !== 'undefined' && chrome.tabs;
    let interval;

    if (isChromeExt) {
      const listener = () => {
        loadOpenTabs();
      };

      chrome.tabs.onCreated.addListener(listener);
      chrome.tabs.onRemoved.addListener(listener);
      chrome.tabs.onUpdated.addListener(listener);
      chrome.tabs.onActivated.addListener(listener);
      chrome.tabs.onMoved.addListener(listener);

      // Slow poll fallback
      interval = setInterval(loadOpenTabs, 20000);

      return () => {
        chrome.tabs.onCreated.removeListener(listener);
        chrome.tabs.onRemoved.removeListener(listener);
        chrome.tabs.onUpdated.removeListener(listener);
        chrome.tabs.onActivated.removeListener(listener);
        chrome.tabs.onMoved.removeListener(listener);
        clearInterval(interval);
      };
    } else {
      interval = setInterval(loadOpenTabs, 4000);
      return () => clearInterval(interval);
    }
  }, []);

  const handleNavigateSession = useCallback((spaceId, sessionId) => {
    setActiveSpace(spaceId);
    setExpandSessionId(sessionId);
    setSearchQuery('');
  }, []);

  if (!hydrated) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-txt-tertiary text-sm">Загрузка...</div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-canvas-deep">
      <Sidebar />
      <div className="flex-1 flex flex-col min-h-screen min-w-0">
        <Topbar
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          onNavigateSession={handleNavigateSession}
        />
        <main className="flex-1 overflow-y-auto overflow-x-hidden px-8 pb-8">
          {activeView === 'now' && (
            <NowView
              searchQuery={searchQuery}
              expandSessionId={expandSessionId}
              onExpandHandled={() => setExpandSessionId(null)}
            />
          )}
          {activeView === 'stats' && <StatsView />}
          {activeView === 'archive' && <ArchiveView />}
        </main>
      </div>
      <Toast />
      <CommandPalette />
    </div>
  );
}
