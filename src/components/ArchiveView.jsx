import React from 'react';
import useStore, { getSessionTabs } from '../store/useStore';
import { isArchived, daysSince } from '../utils/sessions';
import { Icons } from './icons';

export default function ArchiveView() {
  const spaces = useStore((s) => s.spaces);
  const touchSession = useStore((s) => s.touchSession);
  const deleteSession = useStore((s) => s.deleteSession);
  const showToast = useStore((s) => s.showToast);

  // All archived sessions, with parent space attached, oldest first.
  const items = spaces
    .flatMap((sp) => sp.sessions.map((session) => ({ space: sp, session })))
    .filter(({ session }) => isArchived(session))
    .map(({ space, session }) => ({
      space,
      session,
      tabCount: getSessionTabs(session).length,
      days: daysSince(session),
    }))
    .sort((a, b) => b.days - a.days);

  const totalTabs = items.reduce((s, x) => s + x.tabCount, 0);

  // Restore — bump updatedAt so the session reappears in the main grid.
  const handleRestore = (space, session) => {
    touchSession(space.id, session.id);
    showToast('Сессия восстановлена');
  };

  const handleForget = (space, session) => {
    deleteSession(space.id, session.id);
    showToast('Сессия удалена навсегда');
  };

  if (items.length === 0) {
    return (
      <div className="archive-view">
        <section className="archive-hero">
          <span className="eyebrow">Архив</span>
          <h2>Архив пуст</h2>
          <p>Сессии попадают сюда, если их не открывали больше 30 дней.</p>
        </section>
      </div>
    );
  }

  return (
    <div className="archive-view" data-stagger>
      <section className="archive-hero">
        <span className="eyebrow">Архив</span>
        <h2>Сессии, которые ты давно не открывал</h2>
        <p>{items.length} сессий, {totalTabs} вкладок суммарно. Можно вернуть или отпустить.</p>
      </section>

      <div className="archive-list" data-stagger>
        {items.map(({ space, session, tabCount, days }) => {
          const fade = Math.min(0.9, 0.35 + days / 200);
          return (
            <article
              key={session.id}
              className="archive-row"
              style={{ opacity: 1 - (fade - 0.35) * 0.5 }}
            >
              <span className="age-dot" style={{ background: `var(--color-space-${space.color})` }} />
              <div className="body">
                <div className="ttl">{session.title}</div>
                <div className="meta">
                  <span className="space-label">{space.name}</span>
                  <span className="sep">·</span>
                  <span>{tabCount} вкл.</span>
                  <span className="sep">·</span>
                  <span className="days">{days} дн. назад</span>
                </div>
              </div>
              <div className="acts">
                <button className="restore" onClick={() => handleRestore(space, session)}>
                  <Icons.Open size={13} />Восстановить
                </button>
                <button
                  className="forget"
                  title="Удалить навсегда"
                  onClick={() => handleForget(space, session)}
                >
                  <Icons.X size={13} />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
