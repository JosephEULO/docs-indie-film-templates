// Which layout a window gets. Only the usable size decides, never the name of the device. The first four rules are the ones
// in Joey's foldable and device design standard; 'desk' is this app's own, for a Mac window or a large iPad turned wide.
export function pickLayout({ width, height }) {
  if (height < 480) return 'short';       // any phone on its side: the pages move to the left edge
  if (width >= 1200) return 'desk';       // Mac, large iPad turned wide: panels on both sides and the schedule below
  if (width >= 800) return 'two-pane';    // an open foldable turned wide, iPad: one panel beside the work
  if (width >= 600) return 'wide';        // an open foldable held tall, iPad mini held tall
  return 'compact';                       // regular phones, closed foldables, split screen
}

/**
 * The panels that start open. Everything else is one tap away on the toolbar, at every size. `beside` is the panel a screen wants
 * next to the work when there's room for only one, as on an open foldable: the left one, unless the screen says otherwise.
 */
export const startOpen = (layout, height, beside = 'left') => ({
  left: layout === 'desk' || (layout === 'two-pane' && beside === 'left'),
  right: layout === 'desk' || (layout === 'two-pane' && beside === 'right'),
  schedule: (layout === 'desk' && height >= 640) || (layout === 'two-pane' && height >= 760),
});

/** On these layouts a panel sits beside the work. On the others it slides over it, one at a time. The account panel always slides over. */
export const docks = (layout, side, beside = 'left') => (layout === 'desk' && side !== 'account') || (layout === 'two-pane' && side === beside);
