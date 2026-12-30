// The introduction's steps in the browser's own history, so that its back and forward buttons,
// and a phone's swipe, go from step to step as the page's own `back` does. Each step is one
// entry with the address left as it is. Once the sound starts the steps are taken out of the
// way, so that back leaves the site as it would have before them.
//
// An entry's state is `{ step, route, depth }`: the step, the way of sharing the guide is for,
// and how many entries of the introduction's lie under it, itself included. Any entry without
// one is the cover.

const stateOf = (state) => (state && typeof state.step === 'string' && Number.isInteger(state.depth) ? state : null);

// `onStep(step, route)` is called when the visitor goes to a step through the browser, with
// null for the cover. `page` is the window, or a stand-in for one.
export function createTrail({ onStep, page = window }) {
  const { history, location } = page;
  // Where the visitor is: the entry's own state, or null on the cover.
  let at = stateOf(history.state);
  // The address after `#` as it last was: a link pasted into the tab changes it, and makes an
  // entry of its own.
  let hash = location.hash;
  // Set while the steps are being taken out of the way, which the browser reports as a step back.
  let leaving = false;

  page.addEventListener('popstate', (event) => {
    if (location.hash !== hash) {
      // A pasted link changes the look and nothing else: the step stays, on the new entry.
      hash = location.hash;
      if (at) {
        at = { ...at, depth: 0 };
        history.replaceState(at, '');
      }
      return;
    }
    at = stateOf(event.state);
    if (leaving) {
      leaving = false;
      return;
    }
    onStep(at?.step ?? null, at?.route ?? null);
  });

  return {
    // The step the page was on when it was loaded again, `{ step, route }`, or null.
    left: () => (at ? { step: at.step, route: at.route } : null),
    // Goes on to `step`. Coming to the one the visitor is already on adds nothing.
    visit(step, route = null) {
      hash = location.hash;
      if (at?.step === step) {
        if (at.route === route) return;
        at = { ...at, route };
        history.replaceState(at, '');
        return;
      }
      at = { step, route, depth: (at?.depth ?? 0) + 1 };
      history.pushState(at, '');
    },
    // Goes back one entry, which `onStep` then hears of. Says whether there was one.
    back() {
      if (!at?.depth) return false;
      history.back();
      return true;
    },
    // Takes the steps out of the way: the visitor is on the cover, or past it.
    leave() {
      const depth = at?.depth ?? 0;
      if (at && !depth) history.replaceState(null, '');
      at = null;
      if (!depth) return;
      leaving = true;
      history.go(-depth);
    },
  };
}
