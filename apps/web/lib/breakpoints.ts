/**
 * The one width where the coach area switches layout. At or above it: the dark rail and wide
 * content. Below it: the phone layout with the bottom tab bar. Tailwind's `lg` screen is set
 * from this value, so CSS and script always agree.
 */
export const WIDE_PX = 1024;

/** The media query for the wide shell, for code that must know the layout in script. */
export const WIDE_QUERY = `(min-width: ${WIDE_PX}px)`;
