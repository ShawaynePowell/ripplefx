// The sandbox site (…/sandbox/) shares an address with the live site, so it keeps its own copy of
// every saved setting, sign-in and running total: nothing tested there leaks into live, or back.
export const SANDBOX = typeof location !== 'undefined' && /\/sandbox\//.test(location.pathname);
export const ns = (key) => (SANDBOX ? `sandbox.${key}` : key);
