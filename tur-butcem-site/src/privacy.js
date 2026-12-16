// "Bakiyeleri gizle": sayfadaki para tutarlarını •••• ile maskeler.
// Daha önce ThemeSwitcher içindeydi; artık Tercihler panelinden yönetiliyor.
const PRIVACY_KEY = 'muhasebe-balances-hidden';
export const PRIVACY_EVENT = 'muhasebe:privacy-change';
const MONEY_RE = /-?(?:(?:₺|\$|€|£)\s*\d[\d.   ]*(?:,\d{1,6})?|\d[\d.   ]*(?:,\d{1,6})?\s*(?:TL|₺|\$|€|£))/gi;
let observer = null;
const originals = new Map();

const skipped = (node) => Boolean(node?.parentElement?.closest('script,style,input,textarea,select,option,.privacy-trigger'));
const hasMoney = (text) => { MONEY_RE.lastIndex = 0; return MONEY_RE.test(text || ''); };
const maskText = (node) => {
  if (!node || node.nodeType !== Node.TEXT_NODE || skipped(node) || !hasMoney(node.data)) return;
  originals.set(node, node.data);
  MONEY_RE.lastIndex = 0;
  node.data = node.data.replace(MONEY_RE, '••••');
};
const maskTree = (root) => {
  if (!root) return;
  if (root.nodeType === Node.TEXT_NODE) { maskText(root); return; }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) maskText(node);
};
const watch = () => observer?.observe(document.body, { subtree: true, childList: true, characterData: true });
const start = () => {
  document.documentElement.dataset.balances = 'hidden';
  maskTree(document.body);
  observer?.disconnect();
  observer = new MutationObserver((mutations) => {
    observer?.disconnect();
    for (const m of mutations) {
      if (m.type === 'characterData') {
        const node = m.target;
        if (hasMoney(node.data)) { originals.set(node, node.data); maskText(node); }
      } else m.addedNodes.forEach(maskTree);
    }
    watch();
  });
  watch();
};
const stop = () => {
  observer?.disconnect();
  observer = null;
  document.documentElement.dataset.balances = 'visible';
  for (const [node, value] of originals) if (node.isConnected) node.data = value;
  originals.clear();
};

export const privacyHidden = () => { try { return localStorage.getItem(PRIVACY_KEY) === '1'; } catch { return false; } };
export function setPrivacyHidden(on) {
  try { localStorage.setItem(PRIVACY_KEY, on ? '1' : '0'); } catch { /* storage unavailable */ }
  if (on) start(); else if (observer || document.documentElement.dataset.balances === 'hidden') stop();
  window.dispatchEvent(new CustomEvent(PRIVACY_EVENT, { detail: on }));
}
export function installPrivacy() {
  if (privacyHidden()) start();
  else document.documentElement.dataset.balances = 'visible';
}
