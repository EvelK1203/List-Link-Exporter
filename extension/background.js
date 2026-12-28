const addon = globalThis.browser ?? globalThis.chrome;

addon.action.onClicked.addListener(async (tab) => {
  const key = `collector:${tab.id}`;
  const stored = await addon.storage.session.get(key);
  const source = URL.canParse(tab.url) ? new URL(tab.url) : null;
  const origin = source && ["http:", "https:"].includes(source.protocol) ? source.origin : "";
  const savedCollector = stored[key];

  if (savedCollector?.origin === origin) {
    try {
      const collector = await addon.tabs.get(savedCollector.id);
      await addon.tabs.update(collector.id, { active: true });
      await addon.windows.update(collector.windowId, { focused: true });
      return;
    } catch {
      await addon.storage.session.remove(key);
    }
  }

  const address = new URL(addon.runtime.getURL("collector.html"));
  address.searchParams.set("source", tab.id);
  if (origin) address.searchParams.set("origin", origin);
  const collector = await addon.tabs.create({ url: address.href, openerTabId: tab.id });
  await addon.storage.session.set({ [key]: { id: collector.id, origin } });
});

addon.tabs.onRemoved.addListener((tabId) => addon.storage.session.remove(`collector:${tabId}`));
