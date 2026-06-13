import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import useStore, { getSessionTabs } from '../store/useStore';
import { getStorageUsage } from '../utils/chrome';
import ThemeSwitcher from './ThemeSwitcher';
import { Icons } from './icons';
import { isArchived } from '../utils/sessions';

const VIEWS = [
  { id: 'now',     name: 'Сейчас',     icon: 'Grid' },
  { id: 'stats',   name: 'Статистика', icon: 'Sparkle' },
  { id: 'archive', name: 'Архив',      icon: 'Hourglass' },
];

const COLORS = [
  { id: 'media', label: 'Фиолетовый', css: 'bg-space-media' },
  { id: 'projects', label: 'Зелёный', css: 'bg-space-projects' },
  { id: 'crypto', label: 'Коричневый', css: 'bg-space-crypto' },
  { id: 'learning', label: 'Синий', css: 'bg-space-learning' },
  { id: 'personal', label: 'Розовый', css: 'bg-space-personal' },
  { id: 'amber', label: 'Янтарный', css: 'bg-space-amber' },
  { id: 'orange', label: 'Оранжевый', css: 'bg-space-orange' },
  { id: 'coral', label: 'Коралловый', css: 'bg-space-coral' },
  { id: 'rose', label: 'Роза', css: 'bg-space-rose' },
  { id: 'violet', label: 'Фиалковый', css: 'bg-space-violet' },
  { id: 'indigo', label: 'Индиго', css: 'bg-space-indigo' },
  { id: 'teal', label: 'Бирюзовый', css: 'bg-space-teal' },
  { id: 'emerald', label: 'Изумрудный', css: 'bg-space-emerald' },
  { id: 'lime', label: 'Лаймовый', css: 'bg-space-lime' },
  { id: 'slate', label: 'Серый', css: 'bg-space-slate' },
];

const dotColor = (c) => {
  const map = {
    media: 'bg-space-media',
    projects: 'bg-space-projects',
    crypto: 'bg-space-crypto',
    learning: 'bg-space-learning',
    personal: 'bg-space-personal',
    amber: 'bg-space-amber',
    orange: 'bg-space-orange',
    coral: 'bg-space-coral',
    rose: 'bg-space-rose',
    violet: 'bg-space-violet',
    indigo: 'bg-space-indigo',
    teal: 'bg-space-teal',
    emerald: 'bg-space-emerald',
    lime: 'bg-space-lime',
    slate: 'bg-space-slate',
  };
  return map[c] || 'bg-warm';
};

export default function Sidebar() {
  const spaces = useStore((s) => s.spaces);
  const activeSpaceId = useStore((s) => s.activeSpaceId);
  const activeSpaceIdRef = useRef(activeSpaceId);
  activeSpaceIdRef.current = activeSpaceId;

  const activeView = useStore((s) => s.activeView);
  const setActiveView = useStore((s) => s.setActiveView);

  const setActiveSpace = useStore((s) => s.setActiveSpace);
  const addSpace = useStore((s) => s.addSpace);
  const renameSpace = useStore((s) => s.renameSpace);
  const deleteSpace = useStore((s) => s.deleteSpace);
  const updateSpaceColor = useStore((s) => s.updateSpaceColor);

  const [editingId, setEditingId] = useState(null);
  const [editValue, setEditValue] = useState('');
  const [menuId, setMenuId] = useState(null);
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0 });
  const [colorPickerId, setColorPickerId] = useState(null);
  const [isCompact, setIsCompact] = useState(window.innerWidth < 640);
  const [themeModalOpen, setThemeModalOpen] = useState(false);
  const [settingsExpanded, setSettingsExpanded] = useState(false);
  const editRef = useRef(null);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 640) {
        setIsCompact(true);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const openMenu = useCallback((spaceId, e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setMenuPos({ top: rect.top, left: rect.right + 4 });
    setMenuId(menuId === spaceId ? null : spaceId);
  }, [menuId]);

  useEffect(() => {
    if (editingId && editRef.current) editRef.current.focus();
  }, [editingId]);

  const handleAdd = () => {
    const id = addSpace();
    setEditingId(id);
    setEditValue('Новое пространство');
  };

  const commitRename = (id) => {
    if (editValue.trim()) renameSpace(id, editValue.trim());
    setEditingId(null);
  };

  const handleDelete = (sp) => {
    if (sp.sessions.length > 0) {
      if (!confirm(`Удалить "${sp.name}" и все его сессии (${sp.sessions.length})?`)) return;
    }
    deleteSpace(sp.id);
    setMenuId(null);
  };

  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);
  const exportData = useStore((s) => s.exportData);
  const importData = useStore((s) => s.importData);
  const [storageUsage, setStorageUsage] = useState(0);
  const fileInputRef = useRef(null);

  useEffect(() => {
    getStorageUsage().then(setStorageUsage);
  }, [spaces]);

  const totalTabs = spaces.reduce(
    (sum, sp) => sum + sp.sessions.reduce((s2, sess) => s2 + getSessionTabs(sess).length, 0),
    0
  );

  const archiveCount = spaces.reduce(
    (sum, sp) => sum + sp.sessions.filter(isArchived).length,
    0
  );
  const viewCount = { now: spaces.length, stats: null, archive: archiveCount };

  return (
    <aside className={`bg-canvas-base border-r border-white/[0.04] flex flex-col shrink-0 h-screen sticky top-0 transition-all duration-300 ${isCompact ? 'w-16' : 'w-56'}`}>
      {/* Logo */}
      <div className={`pt-5 pb-4 flex items-center gap-2.5 ${isCompact ? 'px-0 flex-col' : 'px-5'}`}>
        <div className="w-9 h-9 rounded-xl bg-warm/15 flex items-center justify-center text-warm shrink-0">
          <svg width="22" height="22" viewBox="0 0 32 32" fill="currentColor">
            <rect x="6.5" y="9" width="13" height="3" rx="1.5" />
            <rect x="6.5" y="14.5" width="19" height="3" rx="1.5" />
            <rect x="12.5" y="20" width="13" height="3" rx="1.5" />
          </svg>
        </div>
        {!isCompact && (
          <>
            <div className="min-w-0">
              <span className="text-txt-primary font-serif font-semibold text-xl tracking-tight block leading-none">TabZen</span>
            </div>
            <button
              onClick={() => setIsCompact(true)}
              className="ml-auto p-1.5 rounded-lg text-txt-muted hover:text-txt-primary hover:bg-canvas-elevated transition-colors shrink-0"
              title="Свернуть панель"
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M9 3L4 8l5 5M14 3L9 8l5 5" />
              </svg>
            </button>
          </>
        )}
        {isCompact && (
          <button
            onClick={() => setIsCompact(false)}
            className="mt-1 p-1.5 rounded-lg text-txt-muted hover:text-txt-primary hover:bg-canvas-elevated transition-colors"
            title="Развернуть панель"
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M2 3l5 5-5 5M7 3l5 5-5 5" />
            </svg>
          </button>
        )}
      </div>

      {/* Spaces */}
      <div className="flex-1 overflow-y-auto px-3">
        {/* View switcher — Сейчас / Статистика / Архив */}
        <div className={`view-switcher ${isCompact ? 'compact' : ''}`}>
          {VIEWS.map((v) => {
            const Ic = Icons[v.icon];
            const ct = viewCount[v.id];
            return (
              <button
                key={v.id}
                className={`vi ${activeView === v.id ? 'active' : ''}`}
                onClick={() => setActiveView(v.id)}
                title={isCompact ? v.name : undefined}
              >
                <span className="ic"><Ic size={14} /></span>
                <span className="nm">{v.name}</span>
                {ct != null && <span className="ct">{ct}</span>}
              </button>
            );
          })}
        </div>

        {activeView === 'now' && (
        <>
        {!isCompact && (
          <div className="text-[10px] font-semibold text-txt-muted tracking-[0.1em] uppercase px-2 mb-2">
            Пространства
          </div>
        )}

        {/* All */}
        <button
          onClick={() => setActiveSpace(null)}
          className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm transition-colors ${isCompact ? 'justify-center' : ''} ${
            activeSpaceId === null
              ? 'bg-canvas-hover text-txt-primary'
              : 'text-txt-secondary hover:text-txt-primary hover:bg-canvas-elevated'
          }`}
          title={isCompact ? `Все (${totalTabs})` : undefined}
        >
          <span className="w-2 h-2 rounded-full bg-warm shrink-0" />
          {!isCompact && (
            <>
              <span className="flex-1 text-left truncate">Все</span>
              <span className="text-xs text-txt-muted">{totalTabs}</span>
            </>
          )}
        </button>

        {/* Each space */}
        {spaces.map((sp) => {
          const spaceTabs = sp.sessions.reduce((s, sess) => s + getSessionTabs(sess).length, 0);
          return (
            <div key={sp.id} className="relative group">
              <button
                onClick={() => setActiveSpace(sp.id)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  openMenu(sp.id, e);
                }}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm transition-colors ${isCompact ? 'justify-center' : ''} ${
                  activeSpaceId === sp.id
                    ? 'bg-canvas-hover text-txt-primary'
                    : 'text-txt-secondary hover:text-txt-primary hover:bg-canvas-elevated'
                }`}
                title={isCompact ? `${sp.name} (${spaceTabs})` : undefined}
              >
                <span className={`w-2 h-2 rounded-full ${dotColor(sp.color)} shrink-0`} />
                {!isCompact && (
                  <>
                    {editingId === sp.id ? (
                      <input
                        ref={editRef}
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        onBlur={() => commitRename(sp.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitRename(sp.id);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className="flex-1 bg-transparent outline-none text-sm text-txt-primary border-b border-warm/40 py-0"
                      />
                    ) : (
                      <span className="flex-1 text-left truncate">{sp.name}</span>
                    )}
                    <span className="text-xs text-txt-muted">{spaceTabs}</span>

                    {/* ... menu trigger */}
                    <span
                      onClick={(e) => {
                        e.stopPropagation();
                        openMenu(sp.id, e);
                      }}
                      className="opacity-0 group-hover:opacity-100 text-txt-muted hover:text-txt-primary transition-opacity cursor-pointer ml-1 text-xs"
                    >
                      ⋯
                    </span>
                  </>
                )}
              </button>
            </div>
          );
        })}

        {/* Add space */}
        <button
          onClick={handleAdd}
          className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm text-txt-muted hover:text-txt-secondary hover:bg-canvas-elevated transition-colors mt-1 ${isCompact ? 'justify-center' : ''}`}
          title={isCompact ? "Добавить пространство" : undefined}
        >
          <span className="w-4 h-4 flex items-center justify-center text-xs shrink-0">+</span>
          {!isCompact && <span>Добавить</span>}
        </button>
        </>
        )}
      </div>

      {/* Settings */}
      <div className="border-t border-white/[0.04] px-3 py-3 space-y-1">
        {isCompact ? (
          <div className="flex flex-col items-center gap-3">
            {/* Theme */}
            <button
              onClick={() => setThemeModalOpen(true)}
              className="p-1.5 rounded-lg text-txt-muted hover:text-txt-primary hover:bg-canvas-elevated transition-colors text-sm leading-none"
              title="Тема оформления"
            >
              🎨
            </button>
            {/* Export data */}
            <button
              onClick={exportData}
              className="p-1.5 rounded-lg text-txt-muted hover:text-txt-primary hover:bg-canvas-elevated transition-colors"
              title="Экспорт данных"
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M4 11v2a1 1 0 001 1h6a1 1 0 001-1v-2M8 2v8m-3-3l3 3 3-3" />
              </svg>
            </button>
            {/* Import data */}
            <button
              onClick={() => fileInputRef.current?.click()}
              className="p-1.5 rounded-lg text-txt-muted hover:text-txt-primary hover:bg-canvas-elevated transition-colors"
              title="Импорт данных"
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M4 11v2a1 1 0 001 1h6a1 1 0 001-1v-2M8 10V2m-3 3l3-3 3 3" />
              </svg>
            </button>
          </div>
        ) : (
          <>
            <button
              onClick={() => setSettingsExpanded(!settingsExpanded)}
              className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-canvas-elevated transition-colors"
            >
              <span className="text-[10px] font-semibold text-txt-muted tracking-[0.1em] uppercase">
                Настройки
              </span>
              <svg
                width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"
                className={`text-txt-muted transition-transform duration-200 ${settingsExpanded ? 'rotate-90' : ''}`}
              >
                <path d="M6 3l5 5-5 5" />
              </svg>
            </button>
            {settingsExpanded && (
              <div className="mt-1 space-y-1 animate-fade-in">
                <div className="px-2 py-1">
                  <span className="text-[10px] font-semibold text-txt-muted tracking-[0.10em] uppercase mb-2 block">
                    Тема
                  </span>
                  <ThemeSwitcher size="inline" />
                </div>
                <label className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-sm text-txt-secondary hover:bg-canvas-elevated cursor-pointer transition-colors">
                  <input
                    type="checkbox"
                    checked={settings.closeOnSave}
                    onChange={(e) => updateSettings({ closeOnSave: e.target.checked })}
                    className="accent-warm w-3.5 h-3.5"
                  />
                  <span className="text-xs leading-tight">Закрывать вкладку при сохранении</span>
                </label>
                <button
                  onClick={exportData}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-txt-secondary hover:text-txt-primary hover:bg-canvas-elevated transition-colors"
                >
                  Экспорт данных
                </button>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-txt-secondary hover:text-txt-primary hover:bg-canvas-elevated transition-colors"
                >
                  Импорт данных
                </button>
                <p className="px-2.5 py-1 text-[10px] text-txt-muted">
                  Использовано: {(storageUsage / (1024 * 1024)).toFixed(2)} MB
                </p>
                <p className="px-2.5 pt-1 pb-0.5 text-[10px] text-txt-muted">
                  TabZen · сделал{' '}
                  <a
                    href="https://karpovanton.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-txt-tertiary hover:text-warm transition-colors"
                  >
                    Антон Карпов
                  </a>
                </p>
              </div>
            )}
          </>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept=".json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (ev) => {
              importData(ev.target.result);
            };
            reader.readAsText(file);
            e.target.value = '';
          }}
        />
        {/* Theme modal — used from compact mode */}
        {themeModalOpen && createPortal(
          <div
            className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/60 animate-fade-in"
            onClick={() => setThemeModalOpen(false)}
          >
            <div
              className="bg-canvas-elevated border border-white/[0.08] rounded-2xl p-5 w-[280px] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-semibold text-txt-primary">Тема оформления</span>
                <button
                  onClick={() => setThemeModalOpen(false)}
                  className="text-txt-muted hover:text-txt-primary text-sm"
                >
                  ✕
                </button>
              </div>
              <ThemeSwitcher size="panel" />
            </div>
          </div>,
          document.body
        )}
      </div>

      {/* Context menu — portal to body so it's never clipped by sidebar overflow */}
      {menuId && createPortal(
        <>
          <div className="fixed inset-0 z-[999]" onClick={() => { setMenuId(null); setColorPickerId(null); }} />
          <div
            className="fixed z-[1000] bg-canvas-elevated border border-white/[0.06] rounded-lg shadow-xl py-1 min-w-[160px] animate-fade-in"
            style={{ top: menuPos.top, left: menuPos.left }}
          >
            {(() => {
              const sp = spaces.find((s) => s.id === menuId);
              if (!sp) return null;
              return (
                <>
                  <button
                    onClick={() => { setEditingId(sp.id); setEditValue(sp.name); setMenuId(null); }}
                    className="w-full text-left px-3 py-1.5 text-sm text-txt-secondary hover:text-txt-primary hover:bg-canvas-hover"
                  >
                    Переименовать
                  </button>
                  <button
                    onClick={() => setColorPickerId(colorPickerId === sp.id ? null : sp.id)}
                    className="w-full text-left px-3 py-1.5 text-sm text-txt-secondary hover:text-txt-primary hover:bg-canvas-hover"
                  >
                    Цвет
                  </button>
                  {colorPickerId === sp.id && (
                    <div className="flex flex-wrap gap-1.5 px-3 py-1.5 max-w-[180px]">
                      {COLORS.map((c) => (
                        <button
                          key={c.id}
                          onClick={() => { updateSpaceColor(sp.id, c.id); setColorPickerId(null); setMenuId(null); }}
                          className={`w-4 h-4 rounded-full ${c.css} ${sp.color === c.id ? 'ring-2 ring-white/40' : ''} hover:scale-125 transition-transform`}
                          title={c.label}
                        />
                      ))}
                    </div>
                  )}
                  <button
                    onClick={() => handleDelete(sp)}
                    className="w-full text-left px-3 py-1.5 text-sm text-rose-accent hover:bg-rose-muted"
                  >
                    Удалить
                  </button>
                </>
              );
            })()}
          </div>
        </>,
        document.body
      )}
    </aside>
  );
}

