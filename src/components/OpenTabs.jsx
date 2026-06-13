import React, { useState, useMemo, useRef, useCallback } from 'react';
import useStore, { getSessionTabs } from '../store/useStore';
import { closeTab, focusTab } from '../utils/chrome';

function Favicon({ url, size = 14 }) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" opacity="0.4">
        <circle cx="8" cy="8" r="6" />
        <path d="M3 8h10M8 2.5c-1.5 2-1.5 9 0 11M8 2.5c1.5 2 1.5 9 0 11" />
      </svg>
    );
  }
  return (
    <img
      src={url}
      width={size}
      height={size}
      alt=""
      className="rounded-sm"
      onError={() => setFailed(true)}
    />
  );
}

function safeHostname(url) {
  try { return new URL(url).hostname; } catch { return url; }
}

export default function OpenTabs({ searchQuery }) {
  const openTabs = useStore((s) => s.openTabs);
  const openTabsLoading = useStore((s) => s.openTabsLoading);
  const spaces = useStore((s) => s.spaces);
  const activeSpaceId = useStore((s) => s.activeSpaceId);
  const saveCurrentTabs = useStore((s) => s.saveCurrentTabs);
  const saveAndCloseAll = useStore((s) => s.saveAndCloseAll);
  const saveByGroups = useStore((s) => s.saveByGroups);
  const sortByDomain = useStore((s) => s.sortByDomain);
  const addTab = useStore((s) => s.addTab);
  const addSession = useStore((s) => s.addSession);
  const settings = useStore((s) => s.settings);

  const suspendAllIdleTabs = useStore((s) => s.suspendAllIdleTabs);
  const mergeDuplicateTabs = useStore((s) => s.mergeDuplicateTabs);
  const discardActiveTab = useStore((s) => s.discardActiveTab);
  const autoClassifyOpenTabs = useStore((s) => s.autoClassifyOpenTabs);
  const lockedTabs = useStore((s) => s.lockedTabs || new Set());
  const toggleLockTab = useStore((s) => s.toggleLockTab);

  const sleepingTabsCount = useMemo(() => openTabs.filter((t) => t.discarded).length, [openTabs]);
  const activeTabsCount = useMemo(() => openTabs.length - sleepingTabsCount, [openTabs, sleepingTabsCount]);
  const estimatedMemorySaved = useMemo(() => sleepingTabsCount * 80, [sleepingTabsCount]);

  const duplicateCounts = useMemo(() => {
    const counts = {};
    for (const t of openTabs) {
      counts[t.url] = (counts[t.url] || 0) + 1;
    }
    return counts;
  }, [openTabs]);

  const [savedIds, setSavedIds] = useState(new Set());
  const [scrollState, setScrollState] = useState({ atStart: true, atEnd: false });
  const scrollRef = useRef(null);

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setScrollState({
      atStart: el.scrollTop <= 2,
      atEnd: el.scrollTop + el.clientHeight >= el.scrollHeight - 2,
    });
  }, []);

  const savedUrls = useMemo(() => {
    const urls = new Set();
    const targetSpaces = activeSpaceId
      ? spaces.filter((s) => s.id === activeSpaceId)
      : spaces;
    for (const sp of targetSpaces) {
      for (const sess of sp.sessions) {
        for (const tab of getSessionTabs(sess)) {
          urls.add(tab.url);
        }
      }
    }
    return urls;
  }, [spaces, activeSpaceId]);

  const filtered = searchQuery
    ? openTabs.filter(
        (t) =>
          (t.title || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
          (t.url || '').toLowerCase().includes(searchQuery.toLowerCase())
      )
    : openTabs;

  const targetSpaceId = activeSpaceId || spaces[0]?.id;

  const handleSaveAll = async () => {
    if (!targetSpaceId) return;
    await saveCurrentTabs(targetSpaceId);
  };

  const handleSaveAndCloseAll = async () => {
    if (!targetSpaceId) return;
    await saveAndCloseAll(targetSpaceId);
  };

  const handleSaveTab = async (tab) => {
    if (!targetSpaceId) return;
    const space = spaces.find((s) => s.id === targetSpaceId);
    if (!space) return;

    let session = space.sessions[0];
    let sId, gId;

    if (session && session.groups[0]) {
      sId = session.id;
      gId = session.groups[0].id;
    } else {
      sId = addSession(targetSpaceId, 'Сохранённые вкладки');
      const updatedSpace = useStore.getState().spaces.find((s) => s.id === targetSpaceId);
      const newSession = updatedSpace?.sessions.find((s) => s.id === sId);
      gId = newSession?.groups[0]?.id;
      if (!gId) return;
    }

    const result = addTab(targetSpaceId, sId, gId, {
      title: tab.title || 'Untitled',
      url: tab.url,
      favicon: tab.favIconUrl || '',
    });

    if (result === 'duplicate') return;

    if (settings.closeOnSave) {
      await closeTab(tab.id);
    }

    setSavedIds((prev) => new Set(prev).add(tab.id));
    setTimeout(() => setSavedIds((prev) => {
      const next = new Set(prev);
      next.delete(tab.id);
      return next;
    }), 1500);
  };

  const handleCloseTab = async (tabId) => {
    await closeTab(tabId);
  };

  return (
    <section className="mb-6">
      <div className="flex items-center gap-3 mb-3">
        <h2 className="text-[10px] font-semibold text-txt-muted tracking-[0.1em] uppercase">
          Открытые вкладки
        </h2>
        {!openTabsLoading && filtered.length > 0 && (
          <>
            <span className="text-xs text-txt-muted bg-canvas-surface px-1.5 py-0.5 rounded">
              {filtered.length}
            </span>
            <div className="flex-1" />
            <button
              onClick={handleSaveAll}
              className="flex items-center gap-1.5 text-xs text-txt-secondary hover:text-warm border border-white/[0.06] rounded-lg px-3 py-1.5 hover:border-warm/30 transition-colors"
            >
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M8 3v10M3 8l5 5 5-5" />
              </svg>
              Сохранить сессию
            </button>
            <button
              onClick={handleSaveAndCloseAll}
              className="flex items-center gap-1.5 text-xs text-txt-muted hover:text-txt-secondary border border-white/[0.06] rounded-lg px-3 py-1.5 hover:border-white/[0.1] transition-colors"
            >
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M8 3v7M3 8l5 2 5-2" />
                <path d="M4 13h8" />
              </svg>
              Сохранить и закрыть все
            </button>
            <button
              onClick={() => targetSpaceId && saveByGroups(targetSpaceId)}
              className="flex items-center gap-1.5 text-xs text-txt-muted hover:text-txt-secondary border border-white/[0.06] rounded-lg px-3 py-1.5 hover:border-white/[0.1] transition-colors"
              title="Сохранить каждую группу Chrome как отдельную сессию"
            >
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                <rect x="1" y="2" width="6" height="5" rx="1" />
                <rect x="9" y="2" width="6" height="5" rx="1" />
                <rect x="1" y="9" width="6" height="5" rx="1" />
                <rect x="9" y="9" width="6" height="5" rx="1" />
              </svg>
              Сохранить по группам
            </button>
            <button
              onClick={() => targetSpaceId && sortByDomain(targetSpaceId)}
              className="flex items-center gap-1.5 text-xs text-txt-muted hover:text-txt-secondary border border-white/[0.06] rounded-lg px-3 py-1.5 hover:border-white/[0.1] transition-colors"
              title="Разобрать вкладки по доменам"
            >
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M2 4h12M4 8h8M6 12h4" />
              </svg>
              Разобрать по сайтам
            </button>
            <button
              onClick={autoClassifyOpenTabs}
              className="flex items-center gap-1.5 text-xs text-space-teal hover:text-white border border-space-teal/20 rounded-lg px-3 py-1.5 hover:bg-space-teal/10 transition-colors font-medium cursor-pointer"
              title="Автоматически распределить открытые вкладки по проектам (Spaces) на основе ключевых слов"
            >
              🤖 Умная сортировка
            </button>
          </>
        )}
      </div>

      {/* Memory Diagnostics Bar */}
      {!openTabsLoading && openTabs.length > 0 && (
        <div className="mb-4 p-3 rounded-xl bg-canvas-surface/40 border border-white/[0.03] flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-4 flex-wrap text-xs text-txt-secondary">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-warm" />
              <span>Активные: <strong>{activeTabsCount}</strong></span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-slate-500" />
              <span>Спят: <strong>{sleepingTabsCount}</strong></span>
            </div>
            {estimatedMemorySaved > 0 && (
              <div className="flex items-center gap-1.5 text-space-teal bg-space-teal/8 px-2 py-0.5 rounded-full font-medium">
                <span>Сэкономлено: ~{estimatedMemorySaved} MB RAM 🌙</span>
              </div>
            )}
          </div>
          
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              onClick={() => suspendAllIdleTabs(false)}
              className="flex items-center gap-1 text-[11px] text-space-teal hover:text-white border border-space-teal/20 hover:bg-space-teal/10 rounded-lg px-2.5 py-1 transition-all cursor-pointer font-medium"
              title="Заморозить неактивные фоновые вкладки (сохраняя закрепленные)"
            >
              🌙 Сон (фоновые)
            </button>
            <button
              onClick={() => suspendAllIdleTabs(true)}
              className="flex items-center gap-1 text-[11px] text-space-indigo hover:text-white border border-space-indigo/20 hover:bg-space-indigo/10 rounded-lg px-2.5 py-1 transition-all cursor-pointer font-medium"
              title="Заморозить абсолютно все вкладки кроме текущей активной"
            >
              💤 Сон (все фоновые)
            </button>
            <button
              onClick={mergeDuplicateTabs}
              className="flex items-center gap-1 text-[11px] text-warm hover:text-white border border-warm/20 hover:bg-warm/10 rounded-lg px-2.5 py-1 transition-all cursor-pointer font-medium"
              title="Найти и закрыть повторяющиеся вкладки"
            >
              ✂️ Слить дубликаты
            </button>
          </div>
        </div>
      )}

      {openTabsLoading ? (
        <div className="flex items-center justify-center py-10">
          <div className="w-8 h-8 rounded-full border-2 border-canvas-hover border-t-warm animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-8 text-txt-muted">
          <div className="text-2xl mb-2 opacity-30">◎</div>
          <p className="text-sm font-medium text-txt-tertiary">
            {searchQuery ? 'Ничего не найдено' : 'Нет открытых вкладок'}
          </p>
        </div>
      ) : (
        <div className="relative min-w-0 max-w-full overflow-hidden">
          {/* Fade edges */}
          {!scrollState.atStart && (
            <div className="pointer-events-none absolute left-0 top-0 right-0 h-4 bg-gradient-to-b from-canvas-deep to-transparent z-10" />
          )}
          {!scrollState.atEnd && filtered.length > 12 && (
            <div className="pointer-events-none absolute left-0 bottom-0 right-0 h-4 bg-gradient-to-t from-canvas-deep to-transparent z-10" />
          )}

          <div
            ref={scrollRef}
            onScroll={handleScroll}
            className="flex flex-wrap gap-2 overflow-y-auto px-1 pb-1 scrollbar-thin"
            style={{ maxHeight: '120px', scrollbarWidth: 'thin' }}
          >
            {filtered.map((tab) => {
              const alreadySaved = savedUrls.has(tab.url);
              return (
                <div
                  key={tab.id}
                  className={`group relative flex items-center gap-1.5 pl-2 pr-1 py-1.5 rounded-lg border transition-all cursor-pointer ${
                    tab.discarded 
                      ? 'bg-canvas-surface/20 border-white/[0.02] opacity-60 hover:opacity-100' 
                      : 'bg-canvas-surface/60 border-white/[0.04] hover:border-white/[0.08] hover:bg-canvas-surface'
                  }`}
                  style={{ maxWidth: '180px', minWidth: '140px' }}
                  onClick={() => focusTab(tab.id)}
                  title={tab.title || 'Новая вкладка'}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(
                      'application/tabzen-browser-tab',
                      JSON.stringify({
                        title: tab.title,
                        url: tab.url,
                        favicon: tab.favIconUrl || '',
                        browserTabId: tab.id,
                      })
                    );
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                >
                  <div className="w-4 h-4 flex items-center justify-center shrink-0 relative">
                    <Favicon url={tab.favIconUrl} />
                    {alreadySaved && (
                      <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-warm border border-canvas-surface" title="Уже сохранена" />
                    )}
                    {duplicateCounts[tab.url] > 1 && (
                      <span className="absolute -bottom-1 -right-1 text-[7px] leading-none px-0.5 py-0.5 rounded-full bg-rose-500 text-white font-bold scale-90 border border-canvas-surface animate-pulse" title="Есть дубликаты!">
                        {duplicateCounts[tab.url]}
                      </span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0 flex items-center gap-1">
                    {tab.lastAccessed && (Date.now() - tab.lastAccessed) > 2 * 60 * 60 * 1000 && !tab.discarded && (
                      <span className="text-[9px] shrink-0" title="Не посещалась > 2 часов (старая вкладка)">⏳</span>
                    )}
                    <p className={`text-[11px] truncate leading-tight ${tab.discarded ? 'text-txt-secondary italic' : 'text-txt-primary'}`}>
                      {tab.title || 'Новая вкладка'}
                    </p>
                  </div>
                  {lockedTabs.has(tab.url) && !tab.discarded && (
                    <span className="text-[9px] text-warm shrink-0" title="Защищена от закрытия/сна">🔒</span>
                  )}
                  {tab.discarded && (
                    <span className="text-[9px] opacity-45 shrink-0" title="Спит">🌙</span>
                  )}
                  {tab.active && !tab.discarded && (
                    <span className="w-1.5 h-1.5 rounded-full bg-warm shrink-0" title="активная" />
                  )}
                  <div className="flex gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={(e) => { e.stopPropagation(); toggleLockTab(tab.url); }}
                      className={`p-0.5 rounded transition-colors ${lockedTabs.has(tab.url) ? 'text-warm hover:bg-warm/15' : 'text-txt-muted hover:text-warm hover:bg-warm/15'}`}
                      title={lockedTabs.has(tab.url) ? "Разблокировать вкладку" : "Заблокировать вкладку (защита от закрытия/сна)"}
                    >
                      {lockedTabs.has(tab.url) ? (
                        <svg width="11" height="11" viewBox="0 0 16 16" fill="currentColor">
                          <path d="M8 1a4 4 0 00-4 4v3H3a1 1 0 00-1 1v6a1 1 0 001 1h10a1 1 0 001-1V9a1 1 0 00-1-1h-1V5a4 4 0 00-4-4zm2 7H6V5a2 2 0 114 0v3z" />
                        </svg>
                      ) : (
                        <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                          <rect x="3" y="6" width="10" height="8" rx="1.5" />
                          <path d="M5 6V4.5a3 3 0 116 0V6" />
                        </svg>
                      )}
                    </button>
                    {!tab.discarded && !tab.active && !lockedTabs.has(tab.url) && (
                      <button
                        onClick={(e) => { e.stopPropagation(); discardActiveTab(tab.id); }}
                        className="p-0.5 rounded hover:bg-space-teal/15 text-txt-muted hover:text-space-teal transition-colors"
                        title="Усыпить (освободить RAM)"
                      >
                        <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                          <path d="M12 9.5a5.5 5.5 0 01-8-8c0 .2 0 .4.1.5a5.5 5.5 0 107.4 7.4c.2.1.3.1.5.1z" />
                        </svg>
                      </button>
                    )}
                    <button
                      onClick={(e) => { e.stopPropagation(); handleSaveTab(tab); }}
                      className="p-0.5 rounded hover:bg-warm/15 text-txt-muted hover:text-warm transition-colors"
                      title="Сохранить"
                    >
                      {savedIds.has(tab.id) ? (
                        <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" className="text-warm">
                          <path d="M4 8l3 3 5-5" />
                        </svg>
                      ) : (
                        <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                          <path d="M8 3v10M3 8l5 5 5-5" />
                        </svg>
                      )}
                    </button>
                    {!lockedTabs.has(tab.url) && (
                      <button
                        onClick={(e) => { e.stopPropagation(); handleCloseTab(tab.id); }}
                        className="p-0.5 rounded hover:bg-rose-muted text-txt-muted hover:text-rose-accent transition-colors"
                        title="Закрыть"
                      >
                        <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                          <path d="M4 4l8 8M12 4l-8 8" />
                        </svg>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
