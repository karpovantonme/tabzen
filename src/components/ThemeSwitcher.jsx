import React from 'react';
import useStore from '../store/useStore';

export const THEMES = [
  { id: 'warm-dark',   name: 'Тёплая тьма',  preview: ['#0E0E10', '#D9B36C', '#ECE9E2'] },
  { id: 'paper-light', name: 'Бумага',       preview: ['#F4EFE2', '#B85638', '#1A1812'] },
  { id: 'pure-white',  name: 'Чистый белый', preview: ['#FFFFFF', '#1A1A1A', '#555550'] },
  { id: 'oled-black',  name: 'OLED Чёрный',  preview: ['#000000', '#FFB454', '#FFFFFF'] },
  { id: 'editorial',   name: 'Редакционная', preview: ['#191D22', '#C98EA1', '#ECE6D9'] },
  { id: 'rose-blush',  name: 'Роза',         preview: ['#F8E8E3', '#C24E6A', '#3D2A26'] },
  { id: 'forest-sage', name: 'Природная',    preview: ['#232C26', '#B9C99A', '#E8DFC8'] },
];

export default function ThemeSwitcher({ size = 'inline' }) {
  const active = useStore((s) => s.settings.theme || 'warm-dark');
  const setTheme = useStore((s) => s.setTheme);

  if (size === 'inline') {
    return (
      <div className="theme-switcher" title="Тема оформления">
        {THEMES.map((t) => (
          <button
            key={t.id}
            className={`theme-swatch ${active === t.id ? 'active' : ''}`}
            onClick={() => setTheme(t.id)}
            title={t.name}
            style={{ background: `linear-gradient(135deg, ${t.preview[0]} 0%, ${t.preview[0]} 50%, ${t.preview[1]} 50%, ${t.preview[1]} 100%)` }}
          />
        ))}
      </div>
    );
  }

  // size === 'panel' — full row layout
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {THEMES.map((t) => (
        <button
          key={t.id}
          onClick={() => setTheme(t.id)}
          style={{
            display: 'flex', alignItems: 'center', gap: 12,
            padding: '8px 12px', borderRadius: 10,
            background: active === t.id ? 'var(--color-canvas-hover)' : 'transparent',
            border: '1px solid', borderColor: active === t.id ? 'var(--color-accent)' : 'var(--color-border-subtle)',
            color: 'var(--color-txt-primary)', cursor: 'pointer', textAlign: 'left',
            fontFamily: 'var(--font-sans)', fontSize: 13,
          }}
        >
          <span style={{ display: 'flex' }}>
            {t.preview.map((c, i) => (
              <span
                key={i}
                style={{
                  width: 14, height: 22, background: c,
                  marginRight: i < 2 ? -4 : 0,
                  borderRadius: i === 0 ? '4px 0 0 4px' : i === 2 ? '0 4px 4px 0' : 0,
                  border: '1px solid rgba(0,0,0,0.20)',
                }}
              />
            ))}
          </span>
          <span style={{ flex: 1 }}>{t.name}</span>
          {active === t.id && <span style={{ color: 'var(--color-accent)', fontSize: 14 }}>✓</span>}
        </button>
      ))}
    </div>
  );
}
