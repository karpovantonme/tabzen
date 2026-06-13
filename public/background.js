// TabZen Background Service Worker (MV3)

chrome.runtime.onInstalled.addListener(() => {
  // Clear any existing context menus to avoid duplicate ID errors on reload
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: "open-tabzen-sidepanel",
      title: "Открыть TabZen сбоку",
      contexts: ["all"]
    }, () => {
      // Accessing chrome.runtime.lastError inside the callback
      // tells Chrome we handled any errors, preventing unhandled exceptions.
      const err = chrome.runtime.lastError;
      if (err) {
        console.log("Context menu handled:", err.message);
      }
    });
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === "open-tabzen-sidepanel") {
    if (tab && tab.windowId != null) {
      try {
        await chrome.sidePanel.open({ windowId: tab.windowId });
      } catch (err) {
        console.error("Failed to open side panel:", err);
      }
    }
  }
});
