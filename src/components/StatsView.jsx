import React, { useState, useEffect, useMemo } from 'react';
import useStore, { getSessionTabs } from '../store/useStore';
import { loadEvents } from '../utils/chrome';

/* Deterministic domain color — hash hostname to a stable hue. */
function domainColor(host) {
  let hash = 0;
  for (let i = 0; i < host.length; i++) {
    hash = ((hash << 5) - hash) + host.charCodeAt(i);
  }
  const hue = Math.abs(hash) % 360;
  return `oklch(0.65 0.13 ${hue})`;
}

const WEEK_MS = 7 * 86400000;
const DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

/* JS getDay(): 0=Sun..6=Sat → our matrix row 0=Mon..6=Sun. */
function dayRow(d) {
  return (d.getDay() + 6) % 7;
}

const Heatmap = ({ data, maxVal }) => (
  <div>
    <div style={{ display: 'grid', gridTemplateColumns: '24px 1fr', gap: 6 }}>
      {data.map((row, d) => (
        <React.Fragment key={d}>
          <div style={{ fontSize: 10, color: 'var(--color-txt-muted)', alignSelf: 'center' }}>{DAYS[d]}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(24, 1fr)', gap: 2 }}>
            {row.map((v, h) => {
              const intensity = maxVal > 0 ? v / maxVal : 0;
              return (
                <div
                  key={h}
                  title={`${DAYS[d]} ${h}:00 — ${v} событий`}
                  style={{
                    aspectRatio: '1 / 1',
                    background: intensity < 0.04
                      ? 'var(--color-canvas-elevated)'
                      : `color-mix(in oklab, var(--color-accent) ${Math.round(intensity * 100)}%, var(--color-canvas-elevated))`,
                    borderRadius: 3,
                  }}
                />
              );
            })}
          </div>
        </React.Fragment>
      ))}
    </div>
    <div style={{ display: 'flex', justifyContent: 'space-between', marginLeft: 30, marginTop: 4, fontSize: 9, color: 'var(--color-txt-muted)' }}>
      <span>0:00</span><span>6:00</span><span>12:00</span><span>18:00</span><span>23:00</span>
    </div>
  </div>
);

export default function StatsView() {
  const spaces = useStore((s) => s.spaces);
  const [events, setEvents] = useState([]);

  useEffect(() => {
    loadEvents().then(setEvents);
  }, []);

  const stats = useMemo(() => {
    const now = Date.now();
    const weekAgo = now - WEEK_MS;

    // --- Weekly metrics from events ---
    const recent = events.filter((e) => {
      const t = new Date(e.at).getTime();
      return !isNaN(t) && t >= weekAgo;
    });
    let tabsSlept = 0, duplicatesMerged = 0, smartSorts = 0;
    for (const e of recent) {
      if (e.type === 'tab.sleep') tabsSlept += 1;
      else if (e.type === 'dedup') duplicatesMerged += (e.meta?.count || 0);
      else if (e.type === 'smart-sort') smartSorts += 1;
    }

    // sessionsSaved — sessions created in the last 7 days
    let sessionsSaved = 0;
    for (const sp of spaces) {
      for (const sess of sp.sessions) {
        const c = new Date(sess.createdAt || 0).getTime();
        if (!isNaN(c) && c >= weekAgo) sessionsSaved += 1;
      }
    }

    const ramSavedGB = (tabsSlept * 80 / 1024);

    // --- Top sites — across all saved tabs ---
    const allTabs = spaces.flatMap((sp) => sp.sessions.flatMap(getSessionTabs));
    const domainCounts = {};
    for (const t of allTabs) {
      try {
        const host = new URL(t.url).hostname.replace(/^www\./, '');
        domainCounts[host] = (domainCounts[host] || 0) + 1;
      } catch { /* skip */ }
    }
    const topDomains = Object.entries(domainCounts)
      .map(([host, count]) => ({ host, count, color: domainColor(host) }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 7);

    // --- Heatmap 7×24 — counts events + session.createdAt ---
    const heatmap = Array.from({ length: 7 }, () => Array(24).fill(0));
    let heatMax = 0;
    const bump = (iso) => {
      const d = new Date(iso);
      if (isNaN(d.getTime())) return;
      const row = dayRow(d);
      const h = d.getHours();
      heatmap[row][h] += 1;
      if (heatmap[row][h] > heatMax) heatMax = heatmap[row][h];
    };
    for (const e of events) bump(e.at);
    for (const sp of spaces) {
      for (const sess of sp.sessions) {
        if (sess.createdAt) bump(sess.createdAt);
      }
    }

    // --- Space activity — saved tab count per space ---
    const topSpaces = spaces
      .map((sp) => ({
        name: sp.name,
        color: sp.color,
        actions: sp.sessions.reduce((s, sess) => s + getSessionTabs(sess).length, 0),
      }))
      .filter((sp) => sp.actions > 0)
      .sort((a, b) => b.actions - a.actions);

    // Weekly average load — saved tabs this week / 7
    const tabsThisWeek = spaces.flatMap((sp) =>
      sp.sessions.filter((sess) => {
        const c = new Date(sess.createdAt || 0).getTime();
        return !isNaN(c) && c >= weekAgo;
      }).flatMap(getSessionTabs)
    ).length;
    const avgLoad = Math.round(tabsThisWeek / 7);

    return {
      tabsSlept, ramSavedGB, sessionsSaved, duplicatesMerged, smartSorts,
      topDomains, heatmap, heatMax, topSpaces, avgLoad,
      hasData: events.length > 0 || allTabs.length > 0,
    };
  }, [events, spaces]);

  const weekLabel = useMemo(() => {
    const fmt = (d) => d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
    const end = new Date();
    const start = new Date(Date.now() - WEEK_MS);
    return `${fmt(start)} – ${fmt(end)}`;
  }, []);

  if (!stats.hasData) {
    return (
      <div className="stats-view">
        <div className="stats-empty">
          <div className="big">◇</div>
          <p>Пока нет данных для статистики</p>
          <p className="sub">Сохраняйте сессии и оптимизируйте вкладки — здесь появятся метрики</p>
        </div>
      </div>
    );
  }

  return (
    <div className="stats-view" data-stagger>
      {/* Hero summary */}
      <section className="stats-hero">
        <span className="eyebrow">На этой неделе · {weekLabel}</span>
        <h2>
          Усыпил <span className="hl">{stats.tabsSlept}</span> вкладок<br />
          и сэкономил <span className="hl">{stats.ramSavedGB.toFixed(1)}&nbsp;GB</span> RAM<span className="moon">🌙</span>
        </h2>
        <div className="hero-stats">
          <div className="hs"><b>{stats.sessionsSaved}</b><span>сессий сохранено</span></div>
          <div className="hs"><b>{stats.duplicatesMerged}</b><span>дубликатов слито</span></div>
          <div className="hs"><b>{stats.smartSorts}</b><span>умных сортировок</span></div>
          <div className="hs"><b>~{stats.avgLoad}&nbsp;вкл/день</b><span>средняя нагрузка</span></div>
        </div>
      </section>

      {/* Two-column row */}
      <div className="stats-grid">
        {/* Top domains */}
        <section className="stats-card">
          <span className="eyebrow">Топ-сайты</span>
          {stats.topDomains.length === 0 ? (
            <p className="footnote">Нет сохранённых вкладок</p>
          ) : (
            <ol className="top-domains">
              {stats.topDomains.map((d, i) => {
                const max = stats.topDomains[0].count || 1;
                return (
                  <li key={d.host}>
                    <span className="rank">{i + 1}</span>
                    <span className="dot" style={{ background: d.color }} />
                    <span className="dom">{d.host}</span>
                    <span className="bar"><span className="bar-fill" style={{ width: `${(d.count / max) * 100}%`, background: d.color }} /></span>
                    <span className="ct">{d.count}</span>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        {/* Heatmap */}
        <section className="stats-card">
          <span className="eyebrow">Когда ты сохраняешь</span>
          <Heatmap data={stats.heatmap} maxVal={stats.heatMax} />
          <p className="footnote">Чем ярче ячейка — тем больше действий в этот час.</p>
        </section>
      </div>

      {/* Spaces activity */}
      <section className="stats-card">
        <span className="eyebrow">Активность пространств</span>
        {stats.topSpaces.length === 0 ? (
          <p className="footnote">Нет сохранённых вкладок в пространствах</p>
        ) : (
          <div className="space-bars">
            {stats.topSpaces.map((sp) => {
              const max = stats.topSpaces[0].actions || 1;
              return (
                <div key={sp.name} className="space-bar">
                  <div className="lbl">
                    <span className="dot" style={{ background: `var(--color-space-${sp.color})` }} />
                    <span>{sp.name}</span>
                  </div>
                  <div className="bar"><span className="bar-fill" style={{ width: `${(sp.actions / max) * 100}%`, background: `var(--color-space-${sp.color})` }} /></div>
                  <span className="ct">{sp.actions}</span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
