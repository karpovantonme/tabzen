import React from 'react';
import OpenTabs from './OpenTabs';
import SessionsGrid from './SessionsGrid';

/* NowView — the default "Сейчас" surface: open tabs + saved sessions grid. */
export default function NowView({ searchQuery, expandSessionId, onExpandHandled }) {
  return (
    <>
      <OpenTabs searchQuery={searchQuery} />
      <SessionsGrid
        searchQuery={searchQuery}
        expandSessionId={expandSessionId}
        onExpandHandled={onExpandHandled}
      />
    </>
  );
}
