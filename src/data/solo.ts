// Growth Control Solo (gcsolo.com): the one place where visitors sign up for the agents.
// Language: scripts/i18n.py points these links at gcsolo.com/uk/ and /ru/ on the translated pages.
// Source: src/scripts/solo-links.js replaces utm_source with the social profile the visitor came from.
export const SOLO_URL = 'https://gcsolo.com/';
export const SOLO_PRICE = '$297 for the first 3 months, then $99 a month';

/** Link to Growth Control Solo. `content` names the page or agent that sent the visitor. */
export const soloLink = (content: string, pilot = true) =>
  `${SOLO_URL}?utm_source=korets.net&utm_medium=referral&utm_campaign=agents&utm_content=${content}${pilot ? '#pilot' : ''}`;
