import React, { useState, useEffect } from 'react';
import useStore from '../store/useStore';

export default function PopupApp() {
  const hydrate = useStore((s) => s.hydrate);
  const hydrated = useStore((s) => s.hydrated);
  const spaces = useStore((s) => s.spaces);
  const openTabs = useStore((s) => s.openTabs);
  const loadOpenTabs = useStore((s) => s.loadOpenTabs);
  const saveCurrentTabs = useStore((s) => s.saveCurrentTabs);
  const addTab = useStore((s) => s.addTab);
  const addSession = useStore((s) => s.addSession);
  const theme = useStore((s) => s.settings.theme || 'warm-dark');

  const [status, setStatus] = useState(null);

  useEffect(() => {
    hydrate();
    loadOpenTabs();
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  if (!hydrated) {
    return (
      <div className="p-4 min-w-[300px] flex items-center justify-center bg-canvas-deep min-h-[220px]">
        <div className="w-6 h-6 rounded-full border border-canvas-hover border-t-warm animate-spin" />
      </div>
    );
  }

  const activeSpaceId = spaces[0]?.id;

  const handleSaveClose = async () => {
    if (!activeSpaceId) return;
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.url) return;

      const space = spaces.find((s) => s.id === activeSpaceId);
      let sId, gId;

      if (space?.sessions[0] && space.sessions[0].groups[0]) {
        sId = space.sessions[0].id;
        gId = space.sessions[0].groups[0].id;
      } else {
        sId = addSession(activeSpaceId, 'Сохранённые вкладки');
        const updatedSpace = useStore.getState().spaces.find((s) => s.id === activeSpaceId);
        gId = updatedSpace?.sessions[0]?.groups[0]?.id;
      }

      if (!gId) return;

      const result = addTab(activeSpaceId, sId, gId, {
        title: tab.title || 'Untitled',
        url: tab.url,
        favicon: tab.favIconUrl || '',
      });

      if (result === 'duplicate') {
        setStatus('Вкладка уже сохранена!');
        setTimeout(() => setStatus(null), 2000);
        return;
      }

      await chrome.tabs.remove(tab.id);
      setStatus('Сохранено и закрыто! 🚀');
      setTimeout(() => window.close(), 800);
    } catch (err) {
      console.error(err);
      setStatus('Ошибка при сохранении');
    }
  };

  const handleSaveAll = async () => {
    if (!activeSpaceId) return;
    try {
      await saveCurrentTabs(activeSpaceId);
      setStatus(`Сохранено ${openTabs.length} вкладок!`);
      setTimeout(() => window.close(), 1000);
    } catch {
      setStatus('Ошибка при сохранении');
    }
  };

  const handleOpenDashboard = () => {
    chrome.tabs.create({ url: 'index.html' });
    window.close();
  };

  const handleOpenSidePanel = async () => {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab) {
        await chrome.sidePanel.open({ windowId: tab.windowId });
        window.close();
      }
    } catch {
      // Fallback if sidePanel.open is not supported in this tab/window context
      chrome.tabs.create({ url: 'index.html' });
      window.close();
    }
  };

  const sleepingTabs = openTabs.filter(t => t.discarded).length;
  const activeTabs = openTabs.length - sleepingTabs;

  return (
    <div className="p-4 min-w-[300px] bg-canvas-deep flex flex-col min-h-[240px] animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded bg-warm/15 flex items-center justify-center text-warm text-xs font-bold shrink-0">
            ◈
          </div>
          <span className="text-sm font-semibold text-txt-primary">TabZen</span>
        </div>
        <div className="text-[10px] text-txt-muted px-2 py-0.5 rounded bg-canvas-elevated border border-white/[0.04]" title="Открытые вкладки">
          {activeTabs} акт. / {sleepingTabs} спят
        </div>
      </div>

      {status && (
        <div className="mb-3 text-xs text-warm bg-warm/10 border border-warm/20 rounded-lg py-2 text-center animate-fade-in font-medium">
          {status}
        </div>
      )}

      {/* Buttons stack */}
      <div className="space-y-2 flex-1 flex flex-col justify-end">
        <button
          onClick={handleSaveClose}
          className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-warm/15 text-warm hover:bg-warm/25 transition-all text-xs font-semibold cursor-pointer border border-warm/10"
        >
          <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M8 3v10M3 8l5 5 5-5" />
          </svg>
          Сохранить и закрыть текущую
        </button>

        <button
          onClick={handleSaveAll}
          className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-canvas-surface border border-white/[0.04] text-txt-secondary hover:text-txt-primary hover:border-white/[0.08] transition-all text-xs font-medium cursor-pointer"
        >
          <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
            <rect x="2" y="2" width="12" height="12" rx="2" />
            <path d="M6 6h4M6 10h4" />
          </svg>
          Сохранить все вкладки ({openTabs.length})
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={handleOpenSidePanel}
            className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-canvas-surface border border-white/[0.04] text-txt-secondary hover:text-txt-primary hover:border-white/[0.08] transition-all text-[11px] font-medium cursor-pointer"
            title="Открыть рабочую область в боковой панели Chrome"
          >
            <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
              <rect x="2" y="2" width="4" height="12" rx="0.5" />
              <rect x="8" y="2" width="6" height="12" rx="0.5" />
            </svg>
            Вбок
          </button>
          
          <button
            onClick={handleOpenDashboard}
            className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-canvas-surface border border-white/[0.04] text-txt-secondary hover:text-txt-primary hover:border-white/[0.08] transition-all text-[11px] font-medium cursor-pointer"
            title="Открыть TabZen на весь экран в новой вкладке"
          >
            <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
              <rect x="2" y="2" width="5" height="5" rx="1" />
              <rect x="9" y="2" width="5" height="5" rx="1" />
              <rect x="2" y="9" width="5" height="5" rx="1" />
              <rect x="9" y="9" width="5" height="5" rx="1" />
            </svg>
            На весь экран
          </button>
        </div>
      </div>
    </div>
  );
}
