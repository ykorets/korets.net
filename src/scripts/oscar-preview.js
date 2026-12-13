const channels = ['Facebook', 'Instagram', 'YouTube', 'Threads', 'X', 'LinkedIn', 'TikTok'];
const products = ['Shade Sail', 'Stretch Tent'];

const posts = [
  { id: 'courtyard', channel: 'Facebook', period: 'earlier', title: 'Courtyard setup', reach: 830, engagements: 48, likes: 36, comments: 7, sessions: 22, inquiries: [['1', 'Stretch Tent']] },
  { id: 'joy', channel: 'Instagram', period: 'recent', title: 'Joy patio reel', reach: 2400, engagements: 168, likes: 124, comments: 18, sessions: 96, inquiries: [['2', 'Shade Sail'], ['2', 'Shade Sail'], ['3', 'Shade Sail'], ['4', 'Stretch Tent']] },
  { id: 'patio', channel: 'Instagram', period: 'earlier', title: 'Patio before and after', reach: 1300, engagements: 78, likes: 62, comments: 9, sessions: 41, inquiries: [['5', 'Shade Sail']] },
  { id: 'shade', channel: 'YouTube', period: 'recent', title: 'One afternoon in the shade', reach: null, engagements: 71, likes: 65, comments: 6, sessions: 31, inquiries: [['6', 'Shade Sail']] },
  { id: 'weather', channel: 'Threads', period: 'earlier', title: 'Planning for windy days', reach: 460, engagements: 24, likes: 19, comments: 3, sessions: 13, inquiries: [] },
  { id: 'rigging', channel: 'X', period: 'recent', title: 'A closer look at rigging', reach: 310, engagements: 13, likes: 10, comments: 0, sessions: 0, inquiries: [] },
  { id: 'venue', channel: 'LinkedIn', period: 'earlier', title: 'Planning an outdoor venue', reach: 720, engagements: 36, likes: 27, comments: 4, sessions: 18, inquiries: [['7', 'Stretch Tent']] },
  { id: 'install', channel: 'TikTok', period: 'recent', title: 'A tent install in 30 seconds', reach: 1860, engagements: 112, likes: 96, comments: 8, sessions: 45, inquiries: [['8', 'Stretch Tent']] },
];

const profileTraffic = [
  { channel: 'Instagram', period: 'recent', sessions: 28, inquiries: [['9', 'Shade Sail']] },
  { channel: 'Facebook', period: 'earlier', sessions: 12, inquiries: [['10', 'Stretch Tent']] },
];
const untaggedTraffic = [
  { period: 'recent', sessions: 17, inquiries: [['11', 'Stretch Tent']] },
  { period: 'earlier', sessions: 9, inquiries: [] },
];

const numbers = new Intl.NumberFormat('en-US');
const percentages = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 });

function format(value) {
  return value === null ? 'Unavailable' : numbers.format(value);
}

function total(rows, metric) {
  return rows.reduce((sum, row) => sum + row[metric], 0);
}

function socialMetrics(rows) {
  const sum = metric => rows.some(row => row[metric] === null) ? null : total(rows, metric);
  const reach = sum('reach');
  const engagements = sum('engagements');
  const rate = reach > 0 && engagements !== null ? percentages.format(engagements / reach) : 'Unavailable';
  return [format(reach), format(engagements), rate, format(sum('likes')), format(sum('comments'))];
}

function attribution(title, rows) {
  const inquiries = new Map(rows.flatMap(row => row.inquiries));
  const count = product => [...inquiries.values()].filter(value => value === product).length;
  return `<div class="oscar-attribution-card">
    <h4>${title}</h4>
    <dl>
      <div><dt>Website sessions</dt><dd>${format(total(rows, 'sessions'))}</dd></div>
      <div><dt>Unique product inquiries</dt><dd>${format(inquiries.size)}</dd></div>
      ${products.map(product => `<div><dt>${product}</dt><dd>${format(count(product))}</dd></div>`).join('')}
    </dl>
  </div>`;
}

const root = document.querySelector('#oscar-analytics');
root.insertAdjacentHTML('beforeend', `<div class="oscar-board" hidden>
    <div class="oscar-filters">
      <div><label for="oscar-period">Date range</label>
        <select id="oscar-period" data-period>
          <option value="all">Nov 16–29, 2026</option>
          <option value="recent">Nov 23–29, 2026</option>
          <option value="earlier">Nov 16–22, 2026</option>
        </select></div>
      <div><label for="oscar-channel">Channel</label><select id="oscar-channel" data-channel></select></div>
      <div><label for="oscar-post">Post</label><select id="oscar-post" data-post></select></div>
    </div>
    <p class="oscar-meta">Sample data · Illustrative snapshot · Updated Nov 30, 2026 · Dates in Pacific time</p>
    <p class="oscar-meta" data-scope role="status"></p>
    <div class="oscar-social">
      <h3 id="oscar-channel-heading">Social performance</h3>
      <div class="oscar-table-scroll" tabindex="0" role="region" aria-labelledby="oscar-channel-heading">
      <table>
        <thead><tr><th scope="col">Channel</th><th scope="col">Reach</th><th scope="col">Engagements</th><th scope="col">Engagement rate</th><th scope="col">Likes</th><th scope="col">Comments</th></tr></thead>
        <tbody data-rows></tbody>
      </table>
      </div>
      <p class="oscar-meta">Engagements include likes, comments and other reported interactions. Engagement rate divides engagements by reach. Reach is summed across the displayed sample posts and may count the same person more than once. Unavailable indicates missing data. The dashboard sample is shown in English.</p>
    </div>
    <h3>Website sessions and product inquiries</h3>
    <div class="oscar-attribution" data-attribution></div>
    <p class="oscar-meta">Post attribution uses tagged post links. Channel-only traffic uses a profile link without a post tag. Inquiries are counted once by inquiry ID, including repeat submissions. Unknown source covers sessions and inquiries with no channel tag.</p>
  </div>`);
const board = root.querySelector('.oscar-board');
const period = board.querySelector('[data-period]');
const channel = board.querySelector('[data-channel]');
const post = board.querySelector('[data-post]');

channel.replaceChildren(new Option('All channels', 'all'), ...channels.map(name => new Option(name)));
channel.value = 'all';

function refresh() {
  const inPeriod = row => period.value === 'all' || row.period === period.value;
  const inChannel = row => channel.value === 'all' || row.channel === channel.value;
  const available = posts.filter(row => inPeriod(row) && inChannel(row));
  const previousPost = post.value;
  post.replaceChildren(new Option('All posts', 'all'), ...available.map(row => new Option(row.title, row.id)));
  post.value = available.some(row => row.id === previousPost) ? previousPost : 'all';
  const selection = available.find(row => row.id === post.value);
  const selectedPosts = selection ? [selection] : available;

  board.querySelector('[data-scope]').textContent = [
    period.selectedOptions[0].text, channel.selectedOptions[0].text, post.selectedOptions[0].text,
  ].join(' · ');
  board.querySelector('[data-rows]').innerHTML = channels
    .filter(name => inChannel({ channel: name }) && (!selection || name === selection.channel))
    .map(name => {
      const rows = selectedPosts.filter(row => row.channel === name);
      const cells = rows.length
        ? socialMetrics(rows).map(value => `<td>${value}</td>`).join('')
        : '<td colspan="5">No sample posts in this period</td>';
      return `<tr><th scope="row">${name}</th>${cells}</tr>`;
    }).join('');

  let cards = attribution(selection ? 'Selected post' : 'Tagged posts', selectedPosts);
  if (!selection) {
    cards += attribution('Channel only', profileTraffic.filter(row => inPeriod(row) && inChannel(row)));
    if (channel.value === 'all') cards += attribution('Unknown source', untaggedTraffic.filter(inPeriod));
  }
  board.querySelector('[data-attribution]').innerHTML = cards;
}

for (const control of [period, channel, post]) control.addEventListener('change', refresh);
refresh();
board.hidden = false;
