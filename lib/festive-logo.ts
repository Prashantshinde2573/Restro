/**
 * Christmas logo (owner's request, 24 Dec 2026): only on the website's top bar and footer and on the
 * app's top corner, until Monday 28 Dec (back to the usual logo from Tuesday 29 Dec, by itself).
 * Bills, QR cards and everywhere else keep the usual logo.
 */
const UNTIL = Date.parse("2026-12-29T00:00:00+05:30");
export const festiveOn = () => Date.now() < UNTIL;
export const festiveSrc = (light: boolean) => (light ? "/brand/restropi-logo-xmas-light.png" : "/brand/restropi-logo-xmas-dark.png");
/** The hat sits above the logo: the picture is this much taller than the logo's own box. */
export const FESTIVE_TALL = 1.404;
/** Width ÷ height of the logo's own box (without the hat). */
export const FESTIVE_RATIO = 3.84;
