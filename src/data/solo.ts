// Growth Control Solo (gcsolo.com): where visitors sign up for the agents. Oscar has its own waitlist.
// Language: scripts/i18n.py points these links at gcsolo.com/uk/ and /ru/ on the translated pages.
// Source: src/scripts/solo-links.js replaces utm_source with the social profile the visitor came from.
export const SOLO_URL = 'https://gcsolo.com/';
export const SOLO_PRICE = '$297 for the first 3 months, then $99 a month';

/** Oscar has its own site and waitlist. scripts/i18n.py points these links at /uk/ and /ru/ there. */
export const oscarLink = (content: string, waitlist = true) =>
  `https://oscar.gcsolo.com/?utm_source=korets.net&utm_medium=referral&utm_campaign=agents&utm_content=${content}${waitlist ? '#price' : ''}`;

/** Link to Growth Control Solo. `content` names the page or agent that sent the visitor. */
export const soloLink = (content: string, pilot = true) =>
  `${SOLO_URL}?utm_source=korets.net&utm_medium=referral&utm_campaign=agents&utm_content=${content}${pilot ? '#pilot' : ''}`;
