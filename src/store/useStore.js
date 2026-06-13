import { create } from 'zustand';
import { spaceId, sessId, groupId, tabId } from '../utils/ids';
import { loadState, saveState, getOpenTabs, loadSettings, saveSettings, getCurrentTab, closeAllTabsExcept, exportAllData, importAllData, getTabGroups, closeTab, discardTab, logEvent } from '../utils/chrome';

const SPACE_COLORS = ['media', 'projects', 'crypto', 'learning', 'personal', 'amber', 'orange', 'coral', 'rose', 'violet', 'indigo', 'teal', 'emerald', 'lime', 'slate'];

const defaultSpaces = [
  { id: 'space_default_1', name: 'Разработка', color: 'media', sessions: [] },
  { id: 'space_default_2', name: 'Медиа', color: 'projects', sessions: [] },
  { id: 'space_default_3', name: 'Соцсети', color: 'crypto', sessions: [] },
  { id: 'space_default_4', name: 'Работа', color: 'learning', sessions: [] },
  { id: 'space_default_5', name: 'Личное', color: 'personal', sessions: [] },
];

function persist(state) {
  saveState({ spaces: state.spaces });
}

// Helper: get all tabs from a session (flatten groups)
export function getSessionTabs(session) {
  return session.groups.flatMap((g) => g.tabs);
}

const useStore = create((set, get) => ({
  // --- State ---
  spaces: defaultSpaces,
  activeSpaceId: null, // null = show all
  activeView: 'now', // 'now' | 'stats' | 'archive' — ephemeral, not persisted
  openTabs: [],
  openTabsLoading: true,
  hydrated: false,
  settings: { closeOnSave: false, theme: 'warm-dark' },
  toast: null, // { message, type } — ephemeral toast
  lockedTabs: new Set(), // Set of locked URLs

  // --- Hydrate from chrome.storage ---
  hydrate: async () => {
    const data = await loadState();
    const settings = await loadSettings();
    const patch = { hydrated: true };
    if (data?.spaces?.length) patch.spaces = data.spaces;
    if (settings) patch.settings = { ...get().settings, ...settings };
    
    // Load locked tabs from chrome storage
    if (typeof chrome !== 'undefined' && chrome.storage) {
      const lockResult = await new Promise((resolve) => {
        chrome.storage.local.get(['tabzen_locked'], (res) => resolve(res.tabzen_locked || []));
      });
      patch.lockedTabs = new Set(lockResult);
    } else {
      patch.lockedTabs = new Set();
    }
    
    set(patch);
  },

  // --- Open tabs ---
  loadOpenTabs: async () => {
    // Only show loading spinner on initial fetch (when openTabs is empty)
    const isInitial = get().openTabs.length === 0 && get().openTabsLoading;
    if (isInitial) set({ openTabsLoading: true });
    const tabs = await getOpenTabs();
    set({ openTabs: tabs, openTabsLoading: false });
  },

  // ============================================
  // SPACE CRUD
  // ============================================
  addSpace: () => {
    const id = spaceId();
    const color = SPACE_COLORS[get().spaces.length % SPACE_COLORS.length];
    set((s) => {
      const spaces = [...s.spaces, { id, name: 'Новое пространство', color, sessions: [] }];
      persist({ spaces });
      return { spaces, activeSpaceId: id };
    });
    return id;
  },

  renameSpace: (id, name) => {
    set((s) => {
      const spaces = s.spaces.map((sp) => (sp.id === id ? { ...sp, name } : sp));
      persist({ spaces });
      return { spaces };
    });
  },

  updateSpaceColor: (id, color) => {
    set((s) => {
      const spaces = s.spaces.map((sp) => (sp.id === id ? { ...sp, color } : sp));
      persist({ spaces });
      return { spaces };
    });
  },

  deleteSpace: (id) => {
    set((s) => {
      const spaces = s.spaces.filter((sp) => sp.id !== id);
      persist({ spaces });
      return { spaces, activeSpaceId: s.activeSpaceId === id ? null : s.activeSpaceId };
    });
  },

  setActiveSpace: (id) => set({ activeSpaceId: id }),

  setActiveView: (v) => set({ activeView: v }),

  // ============================================
  // SESSION CRUD
  // ============================================
  addSession: (spaceIdTarget, title = 'Новая сессия') => {
    const id = sessId();
    set((s) => {
      const spaces = s.spaces.map((sp) => {
        if (sp.id !== spaceIdTarget) return sp;
        return {
          ...sp,
          sessions: [
            ...sp.sessions,
            {
              id,
              title,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              groups: [{ id: groupId(), name: 'Вкладки', tabs: [] }],
            },
          ],
        };
      });
      persist({ spaces });
      return { spaces };
    });
    return id;
  },

  renameSession: (spaceIdTarget, sessionId, title) => {
    set((s) => {
      const spaces = s.spaces.map((sp) => {
        if (sp.id !== spaceIdTarget) return sp;
        return {
          ...sp,
          sessions: sp.sessions.map((sess) =>
            sess.id === sessionId ? { ...sess, title } : sess
          ),
        };
      });
      persist({ spaces });
      return { spaces };
    });
  },

  // Refresh a session's updatedAt — used by Archive "restore" so the
  // session re-appears in the main grid (no longer past the archive threshold).
  touchSession: (spaceIdTarget, sessionId) => {
    const now = new Date().toISOString();
    set((s) => {
      const spaces = s.spaces.map((sp) => {
        if (sp.id !== spaceIdTarget) return sp;
        return {
          ...sp,
          sessions: sp.sessions.map((sess) =>
            sess.id === sessionId ? { ...sess, updatedAt: now } : sess
          ),
        };
      });
      persist({ spaces });
      return { spaces };
    });
  },

  deleteSession: (spaceIdTarget, sessionId) => {
    set((s) => {
      const spaces = s.spaces.map((sp) => {
        if (sp.id !== spaceIdTarget) return sp;
        return { ...sp, sessions: sp.sessions.filter((sess) => sess.id !== sessionId) };
      });
      persist({ spaces });
      return { spaces };
    });
  },

  saveCurrentTabs: async (spaceIdTarget, title) => {
    const tabs = await getOpenTabs();
    if (!tabs.length) return null;

    const id = sessId();
    const sessionTabs = tabs.map((t) => ({
      id: tabId(),
      title: t.title || 'Untitled',
      url: t.url,
      favicon: t.favIconUrl || '',
    }));

    set((s) => {
      const spaces = s.spaces.map((sp) => {
        if (sp.id !== spaceIdTarget) return sp;
        return {
          ...sp,
          sessions: [
            {
              id,
              title: title || `Сессия ${new Date().toLocaleString('ru-RU')}`,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              groups: [{ id: groupId(), name: 'Вкладки', tabs: sessionTabs }],
            },
            ...sp.sessions,
          ],
        };
      });
      persist({ spaces });
      return { spaces };
    });
    logEvent('session.save', { count: sessionTabs.length });
    get().showToast(`Сессия сохранена — ${sessionTabs.length} вкладок`);
    return id;
  },

  // ============================================
  // GROUP CRUD
  // ============================================
  addGroup: (spaceIdTarget, sessionId, name = 'Новая группа') => {
    const id = groupId();
    set((s) => {
      const spaces = s.spaces.map((sp) => {
        if (sp.id !== spaceIdTarget) return sp;
        return {
          ...sp,
          sessions: sp.sessions.map((sess) => {
            if (sess.id !== sessionId) return sess;
            return { ...sess, groups: [...sess.groups, { id, name, tabs: [] }] };
          }),
        };
      });
      persist({ spaces });
      return { spaces };
    });
    return id;
  },

  renameGroup: (spaceIdTarget, sessionId, gId, name) => {
    set((s) => {
      const spaces = s.spaces.map((sp) => {
        if (sp.id !== spaceIdTarget) return sp;
        return {
          ...sp,
          sessions: sp.sessions.map((sess) => {
            if (sess.id !== sessionId) return sess;
            return {
              ...sess,
              groups: sess.groups.map((g) => (g.id === gId ? { ...g, name } : g)),
            };
          }),
        };
      });
      persist({ spaces });
      return { spaces };
    });
  },

  deleteGroup: (spaceIdTarget, sessionId, gId) => {
    set((s) => {
      const spaces = s.spaces.map((sp) => {
        if (sp.id !== spaceIdTarget) return sp;
        return {
          ...sp,
          sessions: sp.sessions.map((sess) => {
            if (sess.id !== sessionId) return sess;
            return { ...sess, groups: sess.groups.filter((g) => g.id !== gId) };
          }),
        };
      });
      persist({ spaces });
      return { spaces };
    });
  },

  // ============================================
  // TAB CRUD
  // ============================================
  addTab: (spaceIdTarget, sessionId, gId, tab) => {
    // Duplicate check: same URL already in this session?
    const space = get().spaces.find((sp) => sp.id === spaceIdTarget);
    const session = space?.sessions.find((sess) => sess.id === sessionId);
    if (session) {
      const existing = getSessionTabs(session).some((t) => t.url === tab.url);
      if (existing) {
        get().showToast('Вкладка уже сохранена', 'warn');
        return 'duplicate';
      }
    }

    const id = tabId();
    const now = new Date().toISOString();
    set((s) => {
      const spaces = s.spaces.map((sp) => {
        if (sp.id !== spaceIdTarget) return sp;
        return {
          ...sp,
          sessions: sp.sessions.map((sess) => {
            if (sess.id !== sessionId) return sess;
            return {
              ...sess,
              updatedAt: now,
              groups: sess.groups.map((g) => {
                if (g.id !== gId) return g;
                return { ...g, tabs: [...g.tabs, { id, ...tab }] };
              }),
            };
          }),
        };
      });
      persist({ spaces });
      return { spaces };
    });
    return id;
  },

  removeTab: (spaceIdTarget, sessionId, gId, tId) => {
    const now = new Date().toISOString();
    set((s) => {
      const spaces = s.spaces.map((sp) => {
        if (sp.id !== spaceIdTarget) return sp;
        return {
          ...sp,
          sessions: sp.sessions.map((sess) => {
            if (sess.id !== sessionId) return sess;
            return {
              ...sess,
              updatedAt: now,
              groups: sess.groups.map((g) => {
                if (g.id !== gId) return g;
                return { ...g, tabs: g.tabs.filter((t) => t.id !== tId) };
              }),
            };
          }),
        };
      });
      persist({ spaces });
      return { spaces };
    });
  },

  moveTab: (fromSpaceId, fromSessionId, fromGroupId, toSpaceId, toSessionId, toGroupId, tId, toIndex) => {
    set((s) => {
      let movedTab = null;
      // Remove from source
      let spaces = s.spaces.map((sp) => {
        if (sp.id !== fromSpaceId) return sp;
        return {
          ...sp,
          sessions: sp.sessions.map((sess) => {
            if (sess.id !== fromSessionId) return sess;
            return {
              ...sess,
              groups: sess.groups.map((g) => {
                if (g.id !== fromGroupId) return g;
                movedTab = g.tabs.find((t) => t.id === tId);
                return { ...g, tabs: g.tabs.filter((t) => t.id !== tId) };
              }),
            };
          }),
        };
      });

      if (!movedTab) return {};

      // Insert into target
      spaces = spaces.map((sp) => {
        if (sp.id !== toSpaceId) return sp;
        return {
          ...sp,
          sessions: sp.sessions.map((sess) => {
            if (sess.id !== toSessionId) return sess;
            return {
              ...sess,
              groups: sess.groups.map((g) => {
                if (g.id !== toGroupId) return g;
                const tabs = [...g.tabs];
                const idx = toIndex != null ? toIndex : tabs.length;
                tabs.splice(idx, 0, movedTab);
                return { ...g, tabs };
              }),
            };
          }),
        };
      });

      persist({ spaces });
      return { spaces };
    });
  },

  // ============================================
  // SAVE & CLOSE ALL
  // ============================================
  saveAndCloseAll: async (spaceIdTarget) => {
    const sessionId = await get().saveCurrentTabs(spaceIdTarget);
    if (!sessionId) return;
    const selfTab = await getCurrentTab();
    await closeAllTabsExcept(selfTab?.id);
  },

  // ============================================
  // SAVE BY CHROME TAB GROUPS
  // ============================================
  saveByGroups: async (spaceIdTarget, closeTabs = false) => {
    const tabs = await getOpenTabs();
    if (!tabs.length) return;

    const uniqueGroupIds = [...new Set(tabs.map((t) => t.groupId).filter((id) => id !== -1 && id !== undefined))];

    // If no groups exist, fall back to single session
    if (uniqueGroupIds.length === 0) {
      return get().saveCurrentTabs(spaceIdTarget);
    }

    const groupMeta = await getTabGroups(uniqueGroupIds);

    // Bucket tabs by groupId
    const buckets = {};
    for (const tab of tabs) {
      const gid = (tab.groupId != null && tab.groupId !== -1) ? tab.groupId : 'ungrouped';
      if (!buckets[gid]) buckets[gid] = [];
      buckets[gid].push(tab);
    }

    const now = new Date().toISOString();
    const newSessions = [];

    for (const [gid, groupTabs] of Object.entries(buckets)) {
      const meta = gid !== 'ungrouped' ? groupMeta[gid] : null;
      const title = meta?.title || (gid === 'ungrouped' ? 'Без группы' : `Группа ${gid}`);
      const sessionTabs = groupTabs.map((t) => ({
        id: tabId(),
        title: t.title || 'Untitled',
        url: t.url,
        favicon: t.favIconUrl || '',
      }));
      newSessions.push({
        id: sessId(),
        title,
        createdAt: now,
        updatedAt: now,
        groups: [{ id: groupId(), name: 'Вкладки', tabs: sessionTabs }],
      });
    }

    set((s) => {
      const spaces = s.spaces.map((sp) => {
        if (sp.id !== spaceIdTarget) return sp;
        return { ...sp, sessions: [...newSessions, ...sp.sessions] };
      });
      persist({ spaces });
      return { spaces };
    });

    const totalTabs = tabs.length;
    get().showToast(`Сохранено ${newSessions.length} сессий — ${totalTabs} вкладок`);

    if (closeTabs) {
      const selfTab = await getCurrentTab();
      await closeAllTabsExcept(selfTab?.id);
    }
  },

  // ============================================
  // SORT BY DOMAIN
  // ============================================
  sortByDomain: async (spaceIdTarget) => {
    const tabs = await getOpenTabs();
    if (!tabs.length) return;

    // Group by domain
    const domainMap = {};
    for (const tab of tabs) {
      let hostname;
      try { hostname = new URL(tab.url).hostname; } catch { hostname = 'other'; }
      if (!domainMap[hostname]) domainMap[hostname] = [];
      domainMap[hostname].push(tab);
    }

    const multiDomains = Object.entries(domainMap).filter(([, t]) => t.length >= 2);
    const singleTabs = Object.entries(domainMap).filter(([, t]) => t.length < 2).flatMap(([, t]) => t);
    const totalSessions = multiDomains.length + (singleTabs.length > 0 ? 1 : 0);

    const msg = `Разобрать ${tabs.length} вкладок по сайтам? Будет создано ~${totalSessions} сессий`;
    if (!confirm(msg)) return;

    const now = new Date().toISOString();
    const newSessions = [];

    // Pretty domain names
    const prettyDomain = (host) => {
      const parts = host.replace(/^www\./, '').split('.');
      if (parts.length >= 2) return parts[parts.length - 2].charAt(0).toUpperCase() + parts[parts.length - 2].slice(1);
      return host;
    };

    for (const [hostname, domainTabs] of multiDomains) {
      const sessionTabs = domainTabs.map((t) => ({
        id: tabId(),
        title: t.title || 'Untitled',
        url: t.url,
        favicon: t.favIconUrl || '',
      }));
      newSessions.push({
        id: sessId(),
        title: prettyDomain(hostname),
        createdAt: now,
        updatedAt: now,
        groups: [{ id: groupId(), name: 'Вкладки', tabs: sessionTabs }],
      });
    }

    if (singleTabs.length > 0) {
      const sessionTabs = singleTabs.map((t) => ({
        id: tabId(),
        title: t.title || 'Untitled',
        url: t.url,
        favicon: t.favIconUrl || '',
      }));
      newSessions.push({
        id: sessId(),
        title: 'Разное',
        createdAt: now,
        updatedAt: now,
        groups: [{ id: groupId(), name: 'Вкладки', tabs: sessionTabs }],
      });
    }

    set((s) => {
      const spaces = s.spaces.map((sp) => {
        if (sp.id !== spaceIdTarget) return sp;
        return { ...sp, sessions: [...newSessions, ...sp.sessions] };
      });
      persist({ spaces });
      return { spaces };
    });

    const closeOnSave = get().settings.closeOnSave;
    if (closeOnSave) {
      const selfTab = await getCurrentTab();
      await closeAllTabsExcept(selfTab?.id);
    }

    get().showToast(`Создано ${newSessions.length} сессий`);
  },

  // ============================================
  // TOAST
  // ============================================
  _toastTimer: null,
  showToast: (message, type = 'info') => {
    clearTimeout(get()._toastTimer);
    const timer = setTimeout(() => set({ toast: null }), 3000);
    set({ toast: { message, type }, _toastTimer: timer });
  },

  // ============================================
  // IMPORT / EXPORT
  // ============================================
  exportData: async () => {
    try {
      const data = await exportAllData();
      if (!data) return;
      const json = JSON.stringify(data, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const date = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `tabzen-backup-${date}.json`;
      a.click();
      URL.revokeObjectURL(url);
      get().showToast('Данные экспортированы');
    } catch {
      get().showToast('Ошибка экспорта', 'error');
    }
  },

  importData: async (jsonString) => {
    try {
      const data = JSON.parse(jsonString);
      if (!data.tabzen?.spaces || !Array.isArray(data.tabzen.spaces)) {
        get().showToast('Неверный формат файла', 'error');
        return false;
      }
      if (!confirm('Это заменит все ваши данные. Продолжить?')) return false;
      await importAllData(data);
      get().showToast('Данные импортированы');
      window.location.reload();
      return true;
    } catch {
      get().showToast('Ошибка: файл повреждён или неверного формата', 'error');
      return false;
    }
  },

  // ============================================
  // SETTINGS
  // ============================================
  updateSettings: (patch) => {
    set((s) => {
      const settings = { ...s.settings, ...patch };
      saveSettings(settings);
      return { settings };
    });
  },

  setTheme: (theme) => {
    set((s) => {
      const settings = { ...s.settings, theme };
      saveSettings(settings);
      return { settings };
    });
  },

  // ============================================
  // MEMORY & DUPLICATE OPTIMIZATIONS
  // ============================================
  discardActiveTab: async (browserTabId) => {
    await discardTab(browserTabId);
    await get().loadOpenTabs();
    logEvent('tab.sleep');
    get().showToast('Вкладка отправлена спать 🌙');
  },

  suspendAllIdleTabs: async (includePinned = false) => {
    const tabs = get().openTabs;
    const locked = get().lockedTabs || new Set();
    const idleTabs = tabs.filter(t => !t.active && !t.audible && !t.discarded && (includePinned ? true : !t.pinned) && !locked.has(t.url));
    if (!idleTabs.length) {
      get().showToast('Все фоновые вкладки уже активны или оптимизированы');
      return;
    }
    for (const tab of idleTabs) {
      await discardTab(tab.id);
    }
    await get().loadOpenTabs();
    get().showToast(`Заморожено ${idleTabs.length} вкладок, освобождено ~${idleTabs.length * 80} MB RAM 🌙`);
  },

  mergeDuplicateTabs: async () => {
    const tabs = get().openTabs;
    if (!tabs.length) return;
    
    const urlMap = {};
    for (const t of tabs) {
      if (!urlMap[t.url]) urlMap[t.url] = [];
      urlMap[t.url].push(t);
    }
    
    const toClose = [];
    for (const [url, list] of Object.entries(urlMap)) {
      if (list.length > 1) {
        const activeIdx = list.findIndex(t => t.active);
        const keepIdx = activeIdx !== -1 ? activeIdx : 0;
        
        list.forEach((t, i) => {
          if (i !== keepIdx) {
            toClose.push(t.id);
          }
        });
      }
    }
    
    if (toClose.length > 0) {
      for (const id of toClose) {
        await closeTab(id);
      }
      await get().loadOpenTabs();
      logEvent('dedup', { count: toClose.length });
      get().showToast(`Удалено ${toClose.length} дубликатов, сохранено ~${toClose.length * 80} MB RAM`);
    } else {
      get().showToast('Дубликатов не найдено');
    }
  },

  toggleLockTab: (url) => {
    set((s) => {
      const locked = new Set(s.lockedTabs || []);
      if (locked.has(url)) {
        locked.delete(url);
        get().showToast('Вкладка разблокирована 🔓');
      } else {
        locked.add(url);
        get().showToast('Вкладка заблокирована 🔒 (защита от закрытия/сна)');
      }
      
      if (typeof chrome !== 'undefined' && chrome.storage) {
        chrome.storage.local.set({ tabzen_locked: [...locked] });
      }
      return { lockedTabs: locked };
    });
  },

  autoClassifyOpenTabs: async () => {
    const tabs = await getOpenTabs();
    if (!tabs.length) {
      get().showToast('Нет открытых вкладок для классификации');
      return;
    }

    const spacesList = get().spaces;
    if (!spacesList.length) return;

    // Helper: find space by name or color keywords
    const findSpaceByKeywords = (keywords) => {
      return spacesList.find(sp => {
        const name = sp.name.toLowerCase();
        const color = sp.color.toLowerCase();
        return keywords.some(kw => name.includes(kw) || color.includes(kw));
      });
    };

    // Dynamically identify target spaces — universal categories
    const devSpace = findSpaceByKeywords(['разработ', 'dev', 'код', 'code', 'программ']);
    const mediaSpace = findSpaceByKeywords(['медиа', 'media', 'видео', 'видос']);
    const socialSpace = findSpaceByKeywords(['соцсет', 'social', 'общени']);
    const workSpace = findSpaceByKeywords(['работ', 'work', 'документ', 'docs', 'офис']);
    const shoppingSpace = findSpaceByKeywords(['покуп', 'shop', 'магазин', 'store']);
    const personalSpace = findSpaceByKeywords(['личн', 'personal', 'rest', 'отдых', 'своё']);

    // Default fallback space
    const defaultTargetSpace = personalSpace || spacesList.find(s => s.id === get().activeSpaceId) || spacesList[0];

    // Keywords definitions — universal categories

    // Разработка — dev tools, code hosting, docs, learning to code
    const devKws = [
      'github', 'gitlab', 'bitbucket', 'stackoverflow', 'stack overflow', 'vercel', 'netlify',
      'localhost', '127.0.0.1', 'npm', 'npmjs', 'mdn', 'developer.mozilla', 'codepen', 'jsfiddle',
      'codesandbox', 'replit', 'react.dev', 'reactjs', 'vuejs', 'vue.js', 'angular', 'svelte',
      'docs.python', 'python.org', 'pypi', 'docker', 'kubernetes', 'cod', 'код', 'разработ',
      'верст', 'programming', 'react', 'nextjs', 'javascript', 'typescript', 'html', 'css', 'python',
      'api', 'devtools'
    ];

    // Медиа — video, streaming, music
    const mediaKws = [
      'youtube', 'youtu.be', 'netflix', 'twitch', 'vimeo', 'kinopoisk', 'кинопоиск', 'spotify',
      'rutube', 'soundcloud', 'apple music', 'кино', 'фильм', 'музыка', 'сериал', 'шоу', 'подкаст',
      'podcast', 'стрим', 'stream'
    ];

    // Соцсети — social networks, messengers
    const socialKws = [
      'twitter.com', 'x.com', 'linkedin', 'facebook', 'instagram', 'reddit', 't.me', 'telegram',
      'vk.com', 'vkontakte', 'threads', 'mastodon', 'tiktok', 'discord', 'whatsapp', 'соцсет'
    ];

    // Покупки — online shopping, marketplaces
    const shoppingKws = [
      'amazon', 'ozon', 'озон', 'wildberries', 'вайлдберриз', 'aliexpress', 'алиэкспресс', 'ebay',
      'avito', 'авито', 'yandex.market', 'маркет', 'shop', 'магазин', 'cart', 'корзина', 'заказ'
    ];

    // Работа и документы — productivity, collaboration docs
    const workKws = [
      'docs.google', 'sheets.google', 'slides.google', 'notion.so', 'notion.com', 'figma',
      'miro.com', 'slack.com', 'trello.com', 'asana.com', 'jira', 'confluence', 'office.com',
      'onedrive', 'dropbox', 'excel', 'word', 'powerpoint', 'документ', 'таблица', 'презентация'
    ];

    const classifiedBuckets = {}; // spaceId -> array of { tab, spaceName }

    const bucketTab = (space, tab) => {
      if (!space) return;
      if (!classifiedBuckets[space.id]) {
        classifiedBuckets[space.id] = [];
      }
      classifiedBuckets[space.id].push({ tab, spaceName: space.name });
    };

    for (const tab of tabs) {
      const title = (tab.title || '').toLowerCase();
      const url = (tab.url || '').toLowerCase();

      let targetSpace = null;

      // 1. YouTube specific classification
      const isYouTube = url.includes('youtube.com') || url.includes('youtu.be');
      if (isYouTube) {
        // Coding-related videos -> Разработка
        if (devKws.some(kw => title.includes(kw))) {
          targetSpace = devSpace;
        }
        // Everything else on YouTube -> Медиа
        else {
          targetSpace = mediaSpace;
        }
      }
      // 2. Category checks by keyword
      else if (devKws.some(kw => title.includes(kw) || url.includes(kw))) {
        targetSpace = devSpace;
      } else if (socialKws.some(kw => title.includes(kw) || url.includes(kw))) {
        targetSpace = socialSpace;
      } else if (shoppingKws.some(kw => title.includes(kw) || url.includes(kw))) {
        targetSpace = shoppingSpace;
      } else if (workKws.some(kw => title.includes(kw) || url.includes(kw))) {
        targetSpace = workSpace;
      } else if (mediaKws.some(kw => title.includes(kw) || url.includes(kw))) {
        targetSpace = mediaSpace;
      }

      // 3. Google Docs / Sheets / General productivity docs routing
      const isProductivityDoc = ['docs.google.com', 'sheets.google.com', 'notion.so', 'miro.com', 'excel'].some(d => url.includes(d));
      if (isProductivityDoc) {
        // Productivity documents route to Работа by default,
        // unless the title is clearly coding-related.
        if (devKws.some(kw => title.includes(kw))) {
          targetSpace = devSpace;
        } else {
          targetSpace = workSpace || defaultTargetSpace;
        }
      }

      if (targetSpace) {
        bucketTab(targetSpace, tab);
      }
    }

    let sortedCount = 0;
    const sortedDetails = {};

    // Build the next spaces array immutably — never mutate existing state objects.
    const spacesPatch = spacesList.map((sp) => {
      const bucket = classifiedBuckets[sp.id];
      if (!bucket || !bucket.length) return sp;

      const now = new Date().toISOString();
      const sessionTabs = bucket.map(({ tab }) => ({
        id: tabId(),
        title: tab.title || 'Untitled',
        url: tab.url,
        favicon: tab.favIconUrl || '',
      }));

      const firstSession = sp.sessions[0];

      if (firstSession && firstSession.groups[0]) {
        // Append into the existing first session, skipping URLs already there.
        const existingUrls = new Set(firstSession.groups[0].tabs.map((t) => t.url));
        const newTabs = sessionTabs.filter((t) => !existingUrls.has(t.url));
        if (newTabs.length === 0) return sp;

        sortedCount += newTabs.length;
        sortedDetails[sp.name] = (sortedDetails[sp.name] || 0) + newTabs.length;

        if (get().settings.closeOnSave) {
          // Close only the browser tabs that were actually filed (not duplicates).
          const newUrls = new Set(newTabs.map((t) => t.url));
          bucket.forEach(({ tab }) => { if (newUrls.has(tab.url)) closeTab(tab.id); });
        }

        const updatedFirst = {
          ...firstSession,
          updatedAt: now,
          groups: firstSession.groups.map((g, i) =>
            i === 0 ? { ...g, tabs: [...g.tabs, ...newTabs] } : g
          ),
        };
        return { ...sp, sessions: [updatedFirst, ...sp.sessions.slice(1)] };
      }

      // No session yet — create a fresh "Авто-сортировка" session.
      sortedCount += sessionTabs.length;
      sortedDetails[sp.name] = (sortedDetails[sp.name] || 0) + sessionTabs.length;
      if (get().settings.closeOnSave) {
        bucket.forEach(({ tab }) => closeTab(tab.id));
      }
      const sess = {
        id: sessId(),
        title: 'Авто-сортировка',
        createdAt: now,
        updatedAt: now,
        groups: [{ id: groupId(), name: 'Вкладки', tabs: sessionTabs }],
      };
      return { ...sp, sessions: [sess, ...sp.sessions] };
    });

    if (sortedCount > 0) {
      set({ spaces: spacesPatch });
      persist({ spaces: spacesPatch });
      await get().loadOpenTabs();
      logEvent('smart-sort', { count: sortedCount });

      const detailStr = Object.entries(sortedDetails)
        .map(([name, count]) => `"${name}": ${count}`)
        .join(', ');
      get().showToast(`🤖 Сортировка: ${sortedCount} вкл. разложены по проектам (${detailStr})`);
    } else {
      get().showToast('Новых вкладок для сортировки не найдено');
    }
  },
}));

export default useStore;
