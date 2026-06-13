import React from 'react';

/* TabZen icon set — 16-grid, stroke 1.5, currentColor.
   Ported from ui_kits/dashboard/icons.jsx as a proper ES module. */
const I = ({ children, size = 14, stroke = 1.5 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={stroke}>
    {children}
  </svg>
);

export const Icons = {
  Search:   (p) => <I {...p}><circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14"/></I>,
  Download: (p) => <I {...p}><path d="M8 3v8M4 7l4 4 4-4"/><path d="M3 13h10"/></I>,
  Plus:     (p) => <I {...p}><path d="M8 3v10M3 8h10"/></I>,
  X:        (p) => <I {...p}><path d="M4 4l8 8M12 4l-8 8"/></I>,
  Chevron:  (p) => <I {...p}><path d="M6 3l5 5-5 5"/></I>,
  Grid:     (p) => <I {...p}><rect x="2" y="2" width="5" height="5" rx="1"/><rect x="9" y="2" width="5" height="5" rx="1"/><rect x="2" y="9" width="5" height="5" rx="1"/><rect x="9" y="9" width="5" height="5" rx="1"/></I>,
  Open:     (p) => <I {...p}><path d="M12 9v4a1 1 0 01-1 1H4a1 1 0 01-1-1V5a1 1 0 011-1h4"/><path d="M9 2h5v5"/><path d="M14 2L7 9"/></I>,
  Save:     (p) => <I {...p}><path d="M8 3v10M3 8l5 5 5-5"/></I>,
  Hourglass:(p) => <I {...p}><path d="M4 2h8M4 14h8M4 2v3l4 3 4-3V2M4 14v-3l4-3 4 3v3"/></I>,
  Sparkle:  (p) => <I {...p}><path d="M8 2v3M8 11v3M2 8h3M11 8h3"/><path d="M4 4l1.5 1.5M12 4l-1.5 1.5M4 12l1.5-1.5M12 12l-1.5-1.5"/></I>,
};

export default Icons;
