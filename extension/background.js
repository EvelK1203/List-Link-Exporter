const addon = globalThis.browser ?? globalThis.chrome;

addon.action.onClicked.addListener(async (tab) => {
  const key = `collector:${tab.id}`;
  const stored = await addon.storage.session.get(key);

  if (stored[key] !== undefined) {
    try {
      const collector = await addon.tabs.get(stored[key]);
      await addon.tabs.update(collector.id, { active: true });
      await addon.windows.update(collector.windowId, { focused: true });
      return;
    } catch {
      await addon.storage.session.remove(key);
    }
  }

  const address = new URL(addon.runtime.getURL("collector.html"));
  address.searchParams.set("source", tab.id);
  const collector = await addon.tabs.create({ url: address.href, openerTabId: tab.id });
  await addon.storage.session.set({ [key]: collector.id });
});

addon.tabs.onRemoved.addListener((tabId) => addon.storage.session.remove(`collector:${tabId}`));
