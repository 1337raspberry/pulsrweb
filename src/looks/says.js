// A look's own wording for the labels the flat pictures share (print/decals.js). Every look with
// a label draws it from the same place, so an entry that words one differently says so in its
// `says`: { as the label has it: as this look does }.

// The wording of the look being built or drawn, or null where it has none of its own.
let own = null;

// `text` as the look being drawn words it.
export const said = (text) => (own && Object.hasOwn(own, text) ? own[text] : text);

// Makes what a shape draws, its extras, under the shape's own wording, and has whatever they
// draw later drawn under it as well.
export function inLook({ says = null }, make) {
  if (!says) return make();
  const under = (run) => {
    const was = own;
    own = says;
    try { return run(); } finally { own = was; }
  };
  const extras = under(make);
  for (const extra of extras) {
    for (const key of ['frame', 'ready', 'setRows']) {
      const does = extra[key];
      if (does) extra[key] = (...given) => under(() => does.apply(extra, given));
    }
  }
  return extras;
}
