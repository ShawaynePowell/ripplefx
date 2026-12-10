// Runs before anything else. RippleFX never runs inside another site's frame: a hidden frame could be used to
// trick clicks into placing trades. If framed, try to break out to a normal tab; if that is blocked, show nothing.
// (GitHub Pages can't send the usual frame-blocking header, so this does the job in the page.)
if (window.top !== window.self) {
  window.RIPPLEFX_FRAMED = true;
  document.documentElement.style.display = 'none';
  try { window.top.location.replace(window.self.location.href); } catch { /* the framing site blocked it: stay blank */ }
}
