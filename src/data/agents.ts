// Agents offered as a hosted connector with a waitlist. One entry = one page at /agents/<slug>/.
// To add an agent: add it here, add its slug to AGENTS in workers/waitlist/worker.js, redeploy the Worker.
import portraits from './agentPortraits.json';

export interface Agent {
  slug: string; name: string; role: string; short: string;
  title: string; titleAccent: string; lead: string;
  metaTitle: string; metaDescription: string;
  does: { tag: string; title: string; points: string[] }[];
  today: string; notYet: string; fits: string;
  noteLabel: string; notePlaceholder: string;
  // Optional structured questions instead of the free-text note.
  platforms?: string[]; budgetSteps?: number[];
  faqs: { q: string; a: string }[];
  color: string; svg: string;
}

export const WAITLIST_GOAL = 10;
export const PLANNED_PRICE = '$49';

const shared = (name: string) => [
  { q: `When does ${name} open?`, a: `When ${WAITLIST_GOAL} businesses are on its waitlist. Building a hosted version takes real work, so I build it when there is clear demand. The counter on this page is the live number.` },
  { q: 'What will it cost?', a: `The planned price is about ${PLANNED_PRICE} a month per business. Joining the waitlist costs nothing and commits you to nothing.` },
  { q: 'How do I use it?', a: `You add ${name} as a connector to your own Claude or ChatGPT and sign in to your accounts. Then you talk to it in plain language, by text or by voice. I will connect the first few businesses myself.` },
  { q: 'Who is behind it?', a: `I am Yaro Korets. ${name} is one of the agents that run my own companies, and I sell the same agents to clients through Growth Control.` },
];

const base: Omit<Agent, 'color' | 'svg'>[] = [
  {
    slug: 'hunter', name: 'Hunter', role: 'Paid ads agent',
    short: 'Researches, builds and manages search and social ad campaigns inside the budgets you set.',
    title: 'A paid ads agent you run from', titleAccent: 'Claude or ChatGPT.',
    lead: 'Hunter researches your market, proposes a strategy, then builds and manages your ad campaigns inside the budgets you set. It runs the advertising for my own companies. A hosted version opens when 10 businesses are on the list.',
    metaTitle: 'Hunter: paid ads AI agent for Claude and ChatGPT — waitlist',
    metaDescription: 'Hunter is an AI agent that researches, builds and manages paid ad campaigns inside your budgets. Join the waitlist for the hosted version you connect to Claude or ChatGPT.',
    does: [
      { tag: 'RESEARCH', title: 'Research and strategy', points: ['Studies your services, prices and competitors', 'Proposes which service to sell, at what price, on which platform', 'Nothing launches until you approve the strategy'] },
      { tag: 'BUILD', title: 'Campaigns and ads', points: ['Builds campaigns, ad groups, keywords and ad copy', 'Works inside the approved strategy and your budgets', 'Blocks the platforms’ auto-applied recommendations'] },
      { tag: 'RUN', title: 'Monitoring and changes', points: ['Watches spend, search terms and tracking every day', 'Pauses what fails and shifts budget to what works', 'Changes that affect money or strategy wait for your approval'] },
      { tag: 'REPORT', title: 'Hypotheses, not dashboards', points: ['Sends hypotheses you accept or reject', 'Aims at specific leads: which service, at what price, from where', 'Every action is logged'] },
    ],
    today: 'In my companies Hunter works with Google Ads, Microsoft Ads, Meta, ChatGPT ads, Pinterest and Yelp. Tick in the form where you advertise: the waitlist decides which platforms the hosted version opens with.',
    notYet: 'Hunter does not make image or video creatives yet. It writes search ads and manages campaigns.',
    fits: 'Owner-led businesses that advertise without a dedicated marketer. My view: under roughly $200K a year in ad spend, an owner plus an agent that reports every week is enough.',
    noteLabel: 'Where do you advertise?', notePlaceholder: '',
    platforms: ['Google Ads', 'Microsoft Ads (Bing)', 'Meta (Facebook, Instagram)', 'ChatGPT ads (OpenAI)', 'Pinterest', 'Yelp', 'Other'],
    // Monthly ad budget in USD; the last step means "that much or more".
    budgetSteps: [500, 1000, 1500, 2000, 3000, 4000, 5000, 7500, 10000, 15000, 20000, 30000, 50000],
    faqs: [
      { q: 'Can Hunter spend more than I allow?', a: 'No. You set the budgets. Hunter moves money only inside them, and changes that affect money or strategy wait for your approval.' },
      { q: 'Do I need to know how ad platforms work?', a: 'No. Hunter explains each proposal in plain language: what it wants to change, why, and what it expects. You accept or reject.' },
    ],
  },
  {
    slug: 'marco', name: 'Marco', role: 'Email outreach agent',
    short: 'Sets up sending, finds companies with a reason to talk now, writes short emails and sorts the replies.',
    title: 'An email outreach agent that starts with', titleAccent: 'deliverability.',
    lead: 'Marco sets up and watches the sending side first, then finds companies with a reason to talk now, writes a short email in your voice and sorts the replies. It runs outreach for my own companies. A hosted version opens when 10 businesses are on the list.',
    metaTitle: 'Marco: email outreach AI agent for Claude and ChatGPT — waitlist',
    metaDescription: 'Marco is an AI agent for B2B email outreach: sender health first, signal-based prospecting, short emails in your voice, reply triage. Join the waitlist for the hosted version.',
    does: [
      { tag: 'SENDING', title: 'Sender health first', points: ['Sending domains, SPF, DKIM, DMARC and mailboxes', 'Warm-up, placement tests and per-mailbox limits', 'No campaign starts until the senders pass'] },
      { tag: 'TARGETS', title: 'Who and when', points: ['Looks for a change in a company that gives a reason to write now', 'Scores and removes duplicates before research', 'Invalid and unknown addresses are removed before sending'] },
      { tag: 'MESSAGE', title: 'Short emails in your voice', points: ['Researches the company before writing', 'First email plus follow-up touches', 'Facts, prices and answers to objections wait for your approval'] },
      { tag: 'REPLIES', title: 'Reply triage', points: ['Reads replies and flags the interested ones', 'Interested: you get the conversation to continue', 'Not interested: removed from the list'] },
    ],
    today: 'Marco runs email outreach for my own companies today. Tell me in the form who you sell to, so I know which lists and signals matter first.',
    notYet: 'Marco is not a bulk mailer. It sends in small daily volumes per mailbox and removes invalid and unknown addresses before sending.',
    fits: 'B2B companies where one new client is worth a real amount and the owner or a small sales team does the selling.',
    noteLabel: 'Who do you sell to? (optional)', notePlaceholder: 'Property managers in Southern California',
    faqs: [
      { q: 'Will Marco send from my main domain?', a: 'No. Outreach goes from separate sending domains set up for it, so your main domain’s reputation is not at risk.' },
      { q: 'Does Marco answer prospects by itself?', a: 'It sorts replies and prepares answers. Anything that states a fact, a price or a promise waits for your approval.' },
    ],
  },
  {
    slug: 'figaro', name: 'Figaro', role: 'Lead response agent',
    short: 'Answers new inquiries from Yelp, website forms, calls and texts, and follows up until there is an answer.',
    title: 'A lead response agent that answers', titleAccent: 'every inquiry.',
    lead: 'Figaro answers new inquiries from Yelp, your website, calls and texts within minutes, keeps the follow-up going and records everything in the CRM. It handles the inquiries of my own company. A hosted version opens when 10 businesses are on the list.',
    metaTitle: 'Figaro: lead response AI agent for Claude and ChatGPT — waitlist',
    metaDescription: 'Figaro is an AI agent that answers inquiries from Yelp, website forms, calls and texts, follows up and keeps the CRM current. Join the waitlist for the hosted version.',
    does: [
      { tag: 'RESPONSE', title: 'First answer in minutes', points: ['Yelp requests and website forms', 'Calls and text messages', 'A voice agent on the phone'] },
      { tag: 'FOLLOW-UP', title: 'Follow-up that does not stall', points: ['Comes back to people who went quiet', 'You see every conversation in one place', 'Promises to a customer stay with you'] },
      { tag: 'RECORD', title: 'Everything in the CRM', points: ['Each inquiry becomes a contact and a deal', 'Messages and call notes are attached', 'Tells you when a customer is ready to be invoiced'] },
      { tag: 'REVIEWS', title: 'Reviews after the job', points: ['Asks for a Google review after the job is done', 'Tells you when a new review comes in', 'No review request before the work is finished'] },
    ],
    today: 'Figaro is in early access. Today it works on Stretch Tent’s inquiries: Yelp, website forms, calls and texts, a voice agent and the CRM, in English. Tell me in the form where your inquiries come from.',
    notYet: 'Figaro does not set prices or send invoices. Money and promises to a customer stay with the owner.',
    fits: 'Local service businesses where the first company to answer usually gets the job: rentals, home services, contractors.',
    noteLabel: 'Where do your inquiries come from? (optional)', notePlaceholder: 'Yelp, website form and phone calls',
    faqs: [
      { q: 'Does the customer know they are talking to an AI agent?', a: 'Yes. My agents introduce and sign themselves by name. The customer sees who did the work.' },
      { q: 'Which languages does Figaro speak?', a: 'English today.' },
    ],
  },
  {
    slug: 'oscar', name: 'Oscar', role: 'Social media agent',
    short: 'Answers questions about your channels in plain language and plans what to publish next from what worked.',
    title: 'A social media agent that starts with', titleAccent: 'what worked.',
    lead: 'Oscar reads your channel analytics, answers questions in plain language and turns the results into what to publish next. It works on my own channels. A hosted version opens when 10 businesses are on the list.',
    metaTitle: 'Oscar: social media AI agent for Claude and ChatGPT — waitlist',
    metaDescription: 'Oscar is an AI agent for social channels: analytics in plain language, search and SEO checks, captions, and a content plan built from results. Join the waitlist for the hosted version.',
    does: [
      { tag: 'ANALYTICS', title: 'Answers instead of reports', points: ['Ask how a channel did over the last 90 days', 'Follow up without rebuilding a report', 'Compares videos, topics and periods'] },
      { tag: 'SEARCH', title: 'Discovery and SEO', points: ['Shows which topics are gaining search visibility', 'Checks titles, descriptions and tags', 'Finds uploads that are missing captions'] },
      { tag: 'PLAN', title: 'What to publish next', points: ['Keeps a bank of your content ideas', 'Ranks them by what the results show', 'Updates the plan as new results come in'] },
      { tag: 'CONTROL', title: 'Defined permissions', points: ['Each tool has a set scope: what it can read, what it can change', 'Nothing is published without your approval', 'Every action is logged'] },
    ],
    today: 'Today Oscar works on YouTube: analytics, search and SEO, channel management, captions and bulk reports. Publishing and planning across Instagram, TikTok and Facebook are being built now. Tell me in the form which channels you run.',
    notYet: 'Oscar does not film or edit video for you, and it does not reply to comments yet.',
    fits: 'Owners and small teams who publish regularly and want to know what worked without opening five dashboards.',
    noteLabel: 'Which channels do you run? (optional)', notePlaceholder: 'YouTube and Instagram, two videos a week',
    faqs: [
      { q: 'Does Oscar post by itself?', a: 'No. It prepares and proposes. Publishing waits for your approval.' },
      { q: 'Which platforms does Oscar support?', a: 'YouTube today. Instagram, TikTok and Facebook are in progress, and the waitlist notes tell me which to open first.' },
    ],
  },
];

export const agents: Agent[] = base.map((a) => ({
  ...a,
  faqs: [...shared(a.name).slice(0, 3), ...a.faqs, shared(a.name)[3]],
  ...(portraits as Record<string, { color: string; svg: string }>)[a.slug],
}));
