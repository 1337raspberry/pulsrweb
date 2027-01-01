// Tells the app round the page `what`. An iOS app listens as `told` and is handed it as it is; an
// Android one listens as `pulsrApp` and is only ever handed text.
export function post(what) {
  window.webkit?.messageHandlers?.told?.postMessage(what);
  window.pulsrApp?.postMessage(JSON.stringify(what));
}
