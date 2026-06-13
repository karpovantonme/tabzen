import React, { useState, useEffect, useRef, useMemo } from 'react';
import useStore, { getSessionTabs } from '../store/useStore';
import { createTab, focusTab } from '../utils/chrome';

export default function CommandPalette() {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  const openTabs = useStore((s) => s.openTabs);
  const spaces = useStore((s) => s.spaces);
  const suspendAllIdleTabs = useStore((s) => s.suspendAllIdleTabs);
  const mergeDuplicateTabs = useStore((s) => s.mergeDuplicateTabs);
  const autoClassifyOpenTabs = useStore((s) => s.autoClassifyOpenTabs);
  const exportData = useStore((s) => s.exportData);
  const showToast = useStore((s) => s.showToast);

  const inputRef = useRef(null);
  const listRef = useRef(null);

  // Bind ⌘K keyboard shortcut
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsOpen((prev) => !prev);
        setQuery('');
        setSelectedIndex(0);
      }
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  // Focus input on open
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  // Command palette commands
  const commands = useMemo(() => [
    {
      id: 'cmd_classify',
      title: 'Умная сортировка вкладок по проектам 🤖',
      subtitle: 'Разложить открытые вкладки по Spaces на основе ключевых слов',
      icon: '🤖',
      action: () => { autoClassifyOpenTabs(); setIsOpen(false); }
    },
    {
      id: 'cmd_sleep_idle',
      title: 'Усыпить фоновые вкладки (сохраняя закрепленные) 🌙',
      subtitle: 'Освободить память без закрытия нужных вкладок',
      icon: '🌙',
      action: () => { suspendAllIdleTabs(false); setIsOpen(false); }
    },
    {
      id: 'cmd_sleep_all',
      title: 'Режим фокуса: усыпить ВСЕ фоновые вкладки 💤',
      subtitle: 'Заморозить всё в текущем окне кроме активной вкладки',
      icon: '💤',
      action: () => { suspendAllIdleTabs(true); setIsOpen(false); }
    },
    {
      id: 'cmd_dedup',
      title: 'Слить дубликаты открытых вкладок ✂️',
      subtitle: 'Закрыть лишние вкладки с одинаковыми адресами',
      icon: '✂️',
      action: () => { mergeDuplicateTabs(); setIsOpen(false); }
    },
    {
      id: 'cmd_export',
      title: 'Экспорт резервной копии данных TabZen 📤',
      subtitle: 'Скачать .json файл всех настроек и пространств',
      icon: '📤',
      action: () => { exportData(); setIsOpen(false); }
    }
  ], [autoClassifyOpenTabs, suspendAllIdleTabs, mergeDuplicateTabs, exportData]);

  // Filter lists based on query
  const items = useMemo(() => {
    const q = query.toLowerCase();

    // If starts with >, show only commands
    if (query.startsWith('>')) {
      const cmdQuery = q.slice(1).trim();
      return commands.filter(c => c.title.toLowerCase().includes(cmdQuery) || c.subtitle.toLowerCase().includes(cmdQuery));
    }

    // Otherwise, match both commands, open tabs, and saved tabs
    const matchedCommands = commands.filter(c => c.title.toLowerCase().includes(q) || c.subtitle.toLowerCase().includes(q));

    const matchedOpenTabs = openTabs
      .filter(t => (t.title || '').toLowerCase().includes(q) || (t.url || '').toLowerCase().includes(q))
      .map(t => ({
        id: `open_tab_${t.id}`,
        title: t.title || 'Новая вкладка',
        subtitle: t.url,
        icon: '🌐',
        badge: t.discarded ? 'спящая 🌙' : 'открытая',
        action: () => { focusTab(t.id); setIsOpen(false); }
      }));

    const matchedSavedTabs = [];
    for (const sp of spaces) {
      for (const sess of sp.sessions) {
        for (const tab of getSessionTabs(sess)) {
          if (tab.title.toLowerCase().includes(q) || tab.url.toLowerCase().includes(q)) {
            matchedSavedTabs.push({
              id: `saved_tab_${tab.id}`,
              title: tab.title,
              subtitle: `${sp.name} › ${sess.title}`,
              icon: '💾',
              badge: 'сохранённая',
              action: () => { createTab(tab.url); setIsOpen(false); }
            });
          }
        }
      }
    }

    // Combine results (limit to avoid overflow)
    return [...matchedCommands, ...matchedOpenTabs, ...matchedSavedTabs.slice(0, 15)].slice(0, 25);
  }, [query, commands, openTabs, spaces]);

  // Reset selection only when the query changes — NOT on every background tab
  // refresh, which would otherwise snap the user's selection back to the top.
  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  // Handle keyboard navigation
  const handleKeyDown = (e) => {
    if (items.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = (selectedIndex + 1) % items.length;
      setSelectedIndex(next);
      scrollIntoView(next);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const next = (selectedIndex - 1 + items.length) % items.length;
      setSelectedIndex(next);
      scrollIntoView(next);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (items[selectedIndex]) {
        items[selectedIndex].action();
      }
    }
  };

  const scrollIntoView = (index) => {
    const listEl = listRef.current;
    if (!listEl) return;
    const itemsEl = listEl.children;
    const targetEl = itemsEl[index];
    if (targetEl) {
      targetEl.scrollIntoView({ block: 'nearest' });
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[10000] bg-black/60 backdrop-blur-xs flex items-start justify-center pt-24 transition-opacity animate-fade-in">
      {/* Background click close */}
      <div className="fixed inset-0 -z-10" onClick={() => setIsOpen(false)} />

      {/* Palette box */}
      <div className="w-[540px] max-h-[480px] bg-canvas-elevated border border-white/[0.08] rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-fade-in">
        
        {/* Search header */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-white/[0.04] bg-canvas-base shrink-0">
          <span className="text-txt-secondary text-sm">🔍</span>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Поиск вкладок, проектов, или введите '>' для команд..."
            className="flex-1 bg-transparent border-none outline-none text-sm text-txt-primary placeholder:text-txt-muted focus:ring-0 focus:outline-none"
          />
          <span className="text-[10px] text-txt-muted bg-canvas-surface border border-white/[0.04] px-1.5 py-0.5 rounded">
            ESC
          </span>
        </div>

        {/* Results list */}
        <div
          ref={listRef}
          className="flex-1 overflow-y-auto py-2 px-2 scrollbar-thin max-h-[360px]"
        >
          {items.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-txt-muted">
              Ничего не найдено. Начните вводить {query.startsWith('>') ? 'команду' : 'поисковый запрос'}...
            </div>
          ) : (
            items.map((item, idx) => (
              <div
                key={item.id || idx}
                onClick={item.action}
                onMouseEnter={() => setSelectedIndex(idx)}
                className={`flex items-center gap-3 px-3 py-2 rounded-xl transition-all cursor-pointer ${
                  idx === selectedIndex 
                    ? 'bg-canvas-hover border-white/[0.02] text-txt-primary' 
                    : 'text-txt-secondary hover:bg-canvas-hover/40'
                }`}
              >
                <span className="text-base shrink-0 select-none">{item.icon}</span>
                <div className="flex-1 min-w-0">
                  <p className={`text-xs font-semibold truncate ${idx === selectedIndex ? 'text-warm' : 'text-txt-primary'}`}>
                    {item.title}
                  </p>
                  <p className="text-[10px] text-txt-muted truncate mt-0.5">
                    {item.subtitle}
                  </p>
                </div>
                {item.badge && (
                  <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider shrink-0 ${
                    item.badge.includes('сп') 
                      ? 'bg-space-teal/10 text-space-teal' 
                      : item.badge === 'открытая' 
                      ? 'bg-warm/15 text-warm' 
                      : 'bg-white/[0.05] text-txt-secondary'
                  }`}>
                    {item.badge}
                  </span>
                )}
              </div>
            ))
          )}
        </div>

        {/* Footer shortcuts helper */}
        <div className="px-4 py-2 bg-canvas-base border-t border-white/[0.03] text-[9px] text-txt-muted flex justify-between shrink-0 select-none">
          <div className="flex gap-2">
            <span>↑↓ Навигация</span>
            <span>↵ Выбрать</span>
          </div>
          <div>
            <span>⌘K переключить</span>
          </div>
        </div>

      </div>
    </div>
  );
}
