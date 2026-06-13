import React, { useState, useRef, useEffect } from 'react';
import useStore, { getSessionTabs } from '../store/useStore';
import { createTab, closeTab } from '../utils/chrome';
import { isArchived } from '../utils/sessions';

function safeHostname(url) {
  try { return new URL(url).hostname; } catch { return url; }
}

function relativeDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  const diffMs = now - d;
  const diffMin = Math.floor(diffMs / 60000);
  const diffHr = Math.floor(diffMs / 3600000);
  const diffDay = Math.floor(diffMs / 86400000);

  if (diffMin < 1) return 'Только что';
  if (diffMin < 60) return `${diffMin} мин. назад`;
  if (diffHr < 24) return `${diffHr} ч. назад`;
  if (diffDay === 1) return 'Вчера';
  if (diffDay < 7) return `${diffDay} дн. назад`;
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' });
}

function FaviconSaved({ url, size = 14 }) {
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
    <img src={url} width={size} height={size} alt="" className="rounded-sm" onError={() => setFailed(true)} />
  );
}

/* Favicon stack — overlapping favicons + "+N" overflow chip */
function FavStack({ favs, max = 7 }) {
  if (!favs || favs.length === 0) return null;
  const visible = favs.slice(0, max);
  const overflow = favs.length - visible.length;
  return (
    <div className="fav-stack">
      {visible.map((f, i) => (
        <span key={i} className="fv">
          {f ? <img src={f} alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} /> : null}
        </span>
      ))}
      {overflow > 0 && <span className="fv more">+{overflow}</span>}
    </div>
  );
}

/* Domain summary — top-3 domains with tab counts */
function DomainSummary({ domains }) {
  if (!domains || domains.length === 0) return null;
  return (
    <div className="dom-summary">
      {domains.slice(0, 3).map((d, i) => (
        <React.Fragment key={d.host}>
          {i > 0 && <span className="sep">·</span>}
          <span className="dom-name">{d.host}</span>
          <span className="dom-count">{d.count}</span>
        </React.Fragment>
      ))}
    </div>
  );
}

function SessionCard({ space, session, forceExpand, onExpandHandled, defaultExpanded }) {
  const renameSession = useStore((s) => s.renameSession);
  const deleteSession = useStore((s) => s.deleteSession);
  const removeTab = useStore((s) => s.removeTab);
  const addTab = useStore((s) => s.addTab);
  const moveTab = useStore((s) => s.moveTab);
  const settings = useStore((s) => s.settings);
  const showToast = useStore((s) => s.showToast);

  const [expanded, setExpanded] = useState(defaultExpanded || false);
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState(session.title);
  const [menuOpen, setMenuOpen] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [dragOverTabIdx, setDragOverTabIdx] = useState(null);
  const inputRef = useRef(null);
  const contentRef = useRef(null);

  useEffect(() => {
    if (editing && inputRef.current) inputRef.current.focus();
  }, [editing]);

  // Force expand from search navigation
  useEffect(() => {
    if (forceExpand) {
      setExpanded(true);
      if (onExpandHandled) onExpandHandled();
    }
  }, [forceExpand]);

  const commit = () => {
    if (editValue.trim()) renameSession(space.id, session.id, editValue.trim());
    setEditing(false);
  };

  const allTabs = getSessionTabs(session);
  const group0Id = session.groups[0]?.id;

  // v2 card preview data — favicon stack + domain summary
  const favs = allTabs.slice(0, 12).map((t) => t.favicon || '');
  const domainCounts = {};
  for (const t of allTabs) {
    try {
      const host = new URL(t.url).hostname.replace(/^www\./, '');
      domainCounts[host] = (domainCounts[host] || 0) + 1;
    } catch { /* skip */ }
  }
  const domains = Object.entries(domainCounts)
    .map(([host, count]) => ({ host, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);

  const stripeVar = space.color ? `var(--color-space-${space.color})` : 'var(--color-accent)';

  const handleRestore = (e) => {
    e.stopPropagation();
    allTabs.forEach((tab) => createTab(tab.url));
    showToast(`Открыто ${allTabs.length} вкладок`);
  };

  const handleDelete = (e) => {
    e.stopPropagation();
    if (allTabs.length > 0 && !confirm(`Удалить сессию "${session.title}" (${allTabs.length} вкл.)?`)) return;
    deleteSession(space.id, session.id);
    showToast('Сессия удалена');
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    setDragOverTabIdx(null);
    if (!group0Id) return;

    const tabData = e.dataTransfer.getData('application/tabzen-tab');
    if (tabData) {
      try {
        const { tabId: tId, fromSpaceId, fromSessionId, fromGroupId } = JSON.parse(tabData);
        moveTab(fromSpaceId, fromSessionId, fromGroupId, space.id, session.id, group0Id, tId, dragOverTabIdx);
      } catch { /* ignore */ }
      return;
    }

    const browserTab = e.dataTransfer.getData('application/tabzen-browser-tab');
    if (browserTab) {
      try {
        const tab = JSON.parse(browserTab);
        const result = addTab(space.id, session.id, group0Id, tab);
        if (result !== 'duplicate' && settings.closeOnSave && tab.browserTabId) {
          closeTab(tab.browserTabId);
        }
      } catch { /* ignore */ }
    }
  };

  const displayDate = session.updatedAt || session.createdAt;

  return (
    <article
      className={`session-card v2 ${dragOver ? 'drag-over' : ''}`}
      style={{ '--stripe': stripeVar }}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = e.dataTransfer.types.includes('application/tabzen-tab') ? 'move' : 'copy';
        setDragOver(true);
      }}
      onDragLeave={() => { setDragOver(false); setDragOverTabIdx(null); }}
      onDrop={handleDrop}
    >
      {/* Collapsed header — v2 */}
      <div className="session-head" onClick={() => setExpanded(!expanded)}>
        <span className={`chev ${expanded ? 'open' : ''}`}>
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M6 3l5 5-5 5" />
          </svg>
        </span>

        <div className="body">
          <div className="ttl-row">
            {editing ? (
              <input
                ref={inputRef}
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                onBlur={commit}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commit();
                  if (e.key === 'Escape') setEditing(false);
                }}
                onClick={(e) => e.stopPropagation()}
                className="edit-input"
              />
            ) : (
              <span className="ttl">{session.title}</span>
            )}
            <span className="space-label">{space.name}</span>
          </div>
          <div className="preview-row">
            {allTabs.length > 0 ? (
              <>
                <FavStack favs={favs} />
                <DomainSummary domains={domains} />
              </>
            ) : (
              <span style={{ fontSize: 11, color: 'var(--color-txt-muted)', fontStyle: 'italic' }}>
                Пусто — перетащите вкладки сюда
              </span>
            )}
          </div>
        </div>

        <div className="metrics">
          <span className="meta"><b>{allTabs.length}</b> вкл.</span>
          {displayDate && <span className="meta">{relativeDate(displayDate)}</span>}
        </div>

        <div className="acts">
          <button onClick={handleRestore} title="Открыть все">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M12 9v4a1 1 0 01-1 1H4a1 1 0 01-1-1V5a1 1 0 011-1h4" />
              <path d="M9 2h5v5" />
              <path d="M14 2L7 9" />
            </svg>
          </button>
          <button className="danger" onClick={handleDelete} title="Удалить">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M4 4l8 8M12 4l-8 8" />
            </svg>
          </button>
          <div className="relative">
            <button
              onClick={(e) => { e.stopPropagation(); setMenuOpen(!menuOpen); }}
              title="Ещё"
            >
              <span className="text-xs">⋯</span>
            </button>
            {menuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={(e) => { e.stopPropagation(); setMenuOpen(false); }} />
                <div className="absolute right-0 top-8 z-50 bg-canvas-elevated border border-white/[0.06] rounded-lg shadow-xl py-1 min-w-[140px] animate-fade-in">
                  <button
                    onClick={(e) => { e.stopPropagation(); setEditing(true); setEditValue(session.title); setMenuOpen(false); }}
                    className="w-full text-left px-3 py-1.5 text-sm text-txt-secondary hover:text-txt-primary hover:bg-canvas-hover"
                  >
                    Переименовать
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Expanded: visual compact grid of tab tiles with a max-height scroll limit */}
      <div
        ref={contentRef}
        className="overflow-hidden transition-[max-height] duration-250 ease-in-out"
        style={{ maxHeight: expanded ? '360px' : '0px' }}
      >
        <div className="border-t border-white/[0.04] px-5 py-4 max-h-[360px] overflow-y-auto scrollbar-thin">
          {allTabs.length === 0 ? (
            <p className="text-xs text-txt-muted text-center py-4">
              Перетащите вкладки сюда
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5">
              {allTabs.map((tab, idx) => {
                const ownerGroup = session.groups.find((g) => g.tabs.some((t) => t.id === tab.id));
                const gId = ownerGroup?.id;
                return (
                  <div
                    key={tab.id}
                    className={`group/tab flex items-center gap-2.5 px-3 py-2 rounded-xl bg-canvas-elevated/30 border border-white/[0.03] hover:border-white/[0.08] hover:bg-canvas-hover transition-all cursor-pointer ${
                      dragOverTabIdx === idx ? 'ring-2 ring-warm/40 bg-warm/5' : ''
                    }`}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData(
                        'application/tabzen-tab',
                        JSON.stringify({ tabId: tab.id, fromSpaceId: space.id, fromSessionId: session.id, fromGroupId: gId })
                      );
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setDragOverTabIdx(idx);
                    }}
                    onDragLeave={() => setDragOverTabIdx(null)}
                    onClick={() => createTab(tab.url)}
                    title={tab.title}
                  >
                    <div className="w-5 h-5 shrink-0 flex items-center justify-center bg-canvas-surface rounded-lg">
                      <FaviconSaved url={tab.favicon} size={14} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-txt-primary truncate group-hover/tab:text-warm transition-colors">{tab.title}</p>
                      <p className="text-[10px] text-txt-secondary truncate leading-none mt-0.5">{safeHostname(tab.url)}</p>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (gId) removeTab(space.id, session.id, gId, tab.id);
                      }}
                      className="p-1 rounded-lg opacity-0 group-hover/tab:opacity-100 hover:bg-rose-muted text-txt-muted hover:text-rose-accent transition-all shrink-0"
                      title="Удалить"
                    >
                      <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M4 4l8 8M12 4l-8 8" />
                      </svg>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

export default function SessionsGrid({ searchQuery, expandSessionId, onExpandHandled }) {
  const spaces = useStore((s) => s.spaces);
  const activeSpaceId = useStore((s) => s.activeSpaceId);
  const addSession = useStore((s) => s.addSession);
  const saveCurrentTabs = useStore((s) => s.saveCurrentTabs);

  const visibleSpaces = activeSpaceId ? spaces.filter((s) => s.id === activeSpaceId) : spaces;

  const allSessions = visibleSpaces.flatMap((sp) =>
    sp.sessions.map((sess) => ({ space: sp, session: sess }))
  );

  const filtered = searchQuery
    ? allSessions.filter(
        ({ session }) =>
          session.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          getSessionTabs(session).some(
            (t) =>
              t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
              t.url.toLowerCase().includes(searchQuery.toLowerCase())
          )
      )
    : allSessions;

  const sorted = [...filtered]
    .filter(({ session }) => !isArchived(session))
    .sort((a, b) => {
      const aTime = a.session.updatedAt || a.session.createdAt || '';
      const bTime = b.session.updatedAt || b.session.createdAt || '';
      return bTime.localeCompare(aTime);
    });

  const targetSpaceId = activeSpaceId || spaces[0]?.id;

  // Check if the active space has sessions
  const activeSpace = activeSpaceId ? spaces.find((s) => s.id === activeSpaceId) : null;
  const showSpaceEmpty = activeSpace && activeSpace.sessions.length === 0 && !searchQuery;

  return (
    <section className="animate-fade-in">
      <div className="flex items-center gap-3 mb-4">
        <h2 className="text-[10px] font-semibold text-txt-muted tracking-[0.1em] uppercase">
          Проекты
        </h2>
        {sorted.length > 0 && (
          <span className="text-xs text-txt-muted bg-canvas-surface px-1.5 py-0.5 rounded">
            {sorted.length}
          </span>
        )}
        <div className="flex-1" />
        {targetSpaceId && (
          <>
            <button
              onClick={() => saveCurrentTabs(targetSpaceId)}
              className="flex items-center gap-1.5 text-xs text-warm border border-warm/20 rounded-lg px-3 py-1.5 hover:bg-warm/10 transition-colors font-medium"
            >
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M8 3v10M3 8l5 5 5-5" />
              </svg>
              Сохранить текущую сессию
            </button>
            <button
              onClick={() => addSession(targetSpaceId)}
              className="flex items-center gap-1.5 text-xs text-txt-secondary border border-white/[0.06] rounded-lg px-3 py-1.5 hover:border-white/[0.1] hover:text-txt-primary transition-colors"
            >
              + Новая сессия
            </button>
          </>
        )}
      </div>

      {showSpaceEmpty ? (
        <div className="text-center py-16 text-txt-muted">
          <svg width="40" height="40" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="0.8" className="mx-auto mb-3 opacity-20">
            <rect x="2" y="2" width="12" height="12" rx="2" />
            <path d="M5 6h6M5 8h4M5 10h5" />
          </svg>
          <p className="text-sm font-medium text-txt-tertiary">
            Нет сохранённых сессий
          </p>
          <p className="text-xs text-txt-muted mt-1">
            Сохраните текущие вкладки или перетащите их сюда
          </p>
        </div>
      ) : sorted.length === 0 ? (
        <div className="text-center py-16 text-txt-muted">
          <div className="text-3xl mb-3 opacity-30">◇</div>
          <p className="text-sm font-medium text-txt-tertiary">
            {searchQuery ? 'Ничего не найдено' : 'Пока нет сессий'}
          </p>
          <p className="text-xs text-txt-muted mt-1">
            {searchQuery
              ? 'Попробуйте другой запрос'
              : 'Сохраните текущие вкладки или создайте пустую сессию'}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3" data-stagger>
          {sorted.map(({ space, session }, index) => (
            <SessionCard
              key={session.id}
              space={space}
              session={session}
              forceExpand={expandSessionId === session.id}
              onExpandHandled={onExpandHandled}
              defaultExpanded={index < 3}
            />
          ))}
        </div>
      )}
    </section>
  );
}
