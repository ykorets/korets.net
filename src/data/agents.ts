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
  // A live demo of the agent's own interface, running on synthetic data.
  demo?: { src: string; title: string; text: string; points: string[] };
  // An illustrated conversation: how the agent answers inside the customer's own AI chat.
  chat?: { title: string; text: string; turns: { you: string; tool: string; reply: string[]; list?: string[]; close?: string }[] };
  faqs: { q: string; a: string }[];
  color: string; svg: string;
}

export const WAITLIST_GOAL = 10;
export const PLANNED_PRICE = '$49';
export const OSCAR_PRICE = '$200 USD per person';
export const OSCAR_JOIN_PATH = '/agents/oscar/join/';

const shared = (name: string, price: string) => [
  { q: `When does ${name} launch?`, a: `When ${WAITLIST_GOAL} businesses are on its waitlist. Building a hosted version takes real work, so I build it when there is clear demand. ${name === 'Oscar' ? 'The signup page shows the live number.' : 'The counter on this page is the live number.'}` },
  { q: 'What will it cost?', a: `The planned price is ${price}. Joining the waitlist costs nothing and commits you to nothing.` },
  { q: 'How do I use it?', a: `You add ${name} as a connector to your own Claude or ChatGPT and sign in to your accounts. Then you talk to it in plain language, by text or by voice. I will connect the first few businesses myself.` },
  { q: 'Who is behind it?', a: `I am Yaro Korets. ${name} is one of the agents that run my own companies, and I sell the same agents to clients through Growth Control.` },
];

const base: Omit<Agent, 'color' | 'svg'>[] = [
  {
    slug: 'hunter', name: 'Hunter', role: 'Paid ads agent',
    short: 'Researches, builds and manages search and social ad campaigns within the budgets you set.',
    title: 'A paid ads agent you run from', titleAccent: 'Claude or ChatGPT.',
    lead: 'Hunter researches your market, proposes a strategy, then builds and manages your ad campaigns within the budgets you set. It runs the advertising for my own companies. A hosted version launches when 10 businesses are on the list.',
    metaTitle: 'Hunter: paid ads AI agent for Claude and ChatGPT — waitlist',
    metaDescription: 'Hunter is an AI agent that researches, builds and manages paid ad campaigns within your budgets. Join the waitlist for the hosted version you connect to Claude or ChatGPT.',
    does: [
      { tag: 'RESEARCH', title: 'Research and strategy', points: ['Studies your services, prices and competitors', 'Proposes which service to sell, at what price, on which platform', 'Nothing launches until you approve the strategy'] },
      { tag: 'BUILD', title: 'Campaigns and ads', points: ['Builds campaigns, ad groups, keywords and ad copy', 'Works within the approved strategy and your budgets', 'Blocks the platforms’ auto-applied recommendations'] },
      { tag: 'RUN', title: 'Monitoring and changes', points: ['Watches spend, search terms and tracking every day', 'Pauses what fails and shifts budget to what works', 'Changes that affect money or strategy wait for your approval'] },
      { tag: 'REPORT', title: 'Hypotheses, not just dashboards', points: ['Sends hypotheses you accept or reject', 'Targets specific leads: which service, at what price, from where', 'Every action is logged'] },
    ],
    today: 'In my companies Hunter works with Google Ads, Microsoft Ads, Meta, ChatGPT ads, Pinterest and Yelp. Select where you advertise in the form: the waitlist decides which platforms the hosted version launches with.',
    notYet: 'Video creatives are not included yet: video costs more and gives you less control over the result, so it comes later. A video generation service such as Higgsfield can be connected for it. Image ads: Hunter puts your images into ads and tests them against each other, and generating the images itself is being added now.',
    fits: 'Owner-led businesses that advertise without a dedicated marketer. My view: under roughly $200K a year in ad spend, an owner plus an agent that reports every week is enough.',
    noteLabel: 'Where do you advertise?', notePlaceholder: '',
    demo: {
      src: '/hunter-demo/', title: 'The dashboard you get',
      text: 'This is Hunter’s own dashboard, running here on synthetic data. Click around: approve a decision, open a campaign, switch to Activity.',
      points: ['Needs you: decisions waiting for your team, each with Hunter’s recommendation and what it changes', 'Experiments: the hypothesis, the goal, where it stands today and which way it leans', 'Results across platforms, then each campaign on its own', 'Activity: every change to the ad accounts, with who asked and who approved'],
    },
    platforms: ['Google Ads', 'Microsoft Ads (Bing)', 'Meta (Facebook, Instagram)', 'ChatGPT ads (OpenAI)', 'Pinterest', 'Yelp', 'Other'],
    // Monthly ad budget in USD; the last step means "that much or more".
    budgetSteps: [500, 1000, 1500, 2000, 3000, 4000, 5000, 7500, 10000, 15000, 20000, 30000, 50000],
    chat: {
      title: 'Or just ask it',
      text: 'Hunter connects to the AI chat you already use. You ask in plain language, by text or by voice; it reads the ad accounts and answers. The same decisions appear in the dashboard.',
      turns: [
        { you: 'How did the ads do this week? Does anything need me?', tool: 'Hunter · weekly report',
          reply: ['Spend was close to plan. Emergency Repair is still your cheapest source of leads, and it ran out of budget before 3 PM on most days.'],
          list: ['Added 14 negative keywords to Emergency Repair: job seekers, DIY, wholesale', 'Started the water heater price test. Day 10 of 21, cost per click under the $5 goal, 4 leads so far', 'Paused 2 Microsoft keywords with spend and no leads in 30 days'],
          close: 'One decision is waiting for you: move $15 a day from Drain Cleaning to Emergency Repair. It is under Needs you in the dashboard.' },
        { you: 'Why is Drain Cleaning so expensive?', tool: 'Hunter · search terms review',
          reply: ['Most of its spend goes to searches from people who want to fix it themselves, not hire someone:'],
          list: ['“how to unclog a drain”', '“drain snake rental”', '“best drain cleaner”'],
          close: 'I can add these as negative keywords. Say the word and I will, and the change will show in Activity.' },
      ],
    },
    faqs: [
      { q: 'Can Hunter spend more than I allow?', a: 'No. You set the budgets. Hunter moves money only within them, and changes that affect money or strategy wait for your approval.' },
      { q: 'Do I need to know how ad platforms work?', a: 'No. Hunter explains each proposal in plain language: what it wants to change, why, and what it expects. You accept or reject.' },
    ],
  },
  {
    slug: 'marco', name: 'Marco', role: 'Email outreach agent',
    short: 'Sets up the sending side, finds companies with a reason to talk now, writes short emails and sorts the replies.',
    title: 'An email outreach agent that starts with', titleAccent: 'deliverability.',
    lead: 'Marco sets up and watches the sending side first, then finds companies with a reason to talk now, writes a short email in your voice and sorts the replies. It runs outreach for my own companies. A hosted version launches when 10 businesses are on the list.',
    metaTitle: 'Marco: email outreach AI agent for Claude and ChatGPT — waitlist',
    metaDescription: 'Marco is an AI agent for B2B email outreach: sender health first, signal-based prospecting, short emails in your voice, reply triage. Join the waitlist for the hosted version.',
    does: [
      { tag: 'SENDING', title: 'Sender health first', points: ['Sending domains, SPF, DKIM, DMARC and mailboxes', 'Warm-up, placement tests and per-mailbox limits', 'No campaign starts until the senders pass'] },
      { tag: 'TARGETS', title: 'Who and when', points: ['Looks for a change in a company that gives a reason to write now', 'Scores prospects and removes duplicates before research', 'Invalid and unknown addresses are removed before sending'] },
      { tag: 'MESSAGE', title: 'Short emails in your voice', points: ['Researches the company before writing', 'First email plus follow-up touches', 'Facts, prices and answers to objections wait for your approval'] },
      { tag: 'REPLIES', title: 'Reply triage', points: ['Reads replies and flags the interested ones', 'Interested: the conversation is handed to you', 'Not interested: removed from the list'] },
    ],
    today: 'Marco runs email outreach for my own companies today. Tell me in the form who you sell to, so I know which lists and signals matter first.',
    notYet: 'Marco is not a bulk mailer. It sends in small daily volumes per mailbox and removes invalid and unknown addresses before sending.',
    fits: 'B2B companies where one new client is worth real money and the owner or a small sales team does the selling.',
    noteLabel: 'Who do you sell to? (optional)', notePlaceholder: 'Property managers in Southern California',
    faqs: [
      { q: 'Will Marco send from my main domain?', a: 'No. Outreach is sent from separate sending domains set up for it, so your main domain’s reputation is not at risk.' },
      { q: 'Does Marco answer prospects by itself?', a: 'It sorts replies and prepares answers. Anything that states a fact, a price or a promise waits for your approval.' },
    ],
  },
  {
    slug: 'figaro', name: 'Figaro', role: 'Lead response agent',
    short: 'Answers new inquiries from Yelp, website forms, calls and texts, and follows up until there is an answer.',
    title: 'A lead response agent that answers', titleAccent: 'every inquiry.',
    lead: 'Figaro answers new inquiries from Yelp, your website, calls and texts within minutes, keeps the follow-up going and records everything in the CRM. It handles inquiries for my own company. A hosted version launches when 10 businesses are on the list.',
    metaTitle: 'Figaro: lead response AI agent for Claude and ChatGPT — waitlist',
    metaDescription: 'Figaro is an AI agent that answers inquiries from Yelp, website forms, calls and texts, follows up and keeps the CRM current. Join the waitlist for the hosted version.',
    does: [
      { tag: 'RESPONSE', title: 'First answer in minutes', points: ['Yelp requests and website forms', 'Calls and text messages', 'A voice agent on the phone'] },
      { tag: 'FOLLOW-UP', title: 'Follow-up that does not stall', points: ['Follows up with people who went quiet', 'You see every conversation in one place', 'Only you make promises to a customer'] },
      { tag: 'RECORD', title: 'Everything in the CRM', points: ['Each inquiry becomes a contact and a deal', 'Messages and call notes are attached', 'Tells you when a customer is ready to be invoiced'] },
      { tag: 'REVIEWS', title: 'Reviews after the job', points: ['Asks for a Google review after the job is done', 'Tells you when a new review comes in', 'No review request before the work is finished'] },
    ],
    today: 'Figaro is in early access. Today it handles Stretch Tent’s inquiries from Yelp, website forms, calls and texts, with a voice agent and the CRM, in English. Tell me in the form where your inquiries come from.',
    notYet: 'Figaro does not set prices or send invoices. Money decisions and promises to a customer stay with the owner.',
    fits: 'Local service businesses where the first company to answer usually gets the job: rentals, home services, contractors.',
    noteLabel: 'Where do your inquiries come from? (optional)', notePlaceholder: 'Yelp, website form and phone calls',
    faqs: [
      { q: 'Does the customer know they are talking to an AI agent?', a: 'Yes. My agents introduce themselves and sign their messages by name. The customer sees who did the work.' },
      { q: 'Which languages does Figaro speak?', a: 'English today.' },
    ],
  },
  {
    slug: 'oscar', name: 'Oscar', role: 'Social media agent',
    short: 'Plans your content, writes the posts, publishes them to your channels and learns from the results.',
    title: 'A social media agent that plans, writes and', titleAccent: 'publishes.',
    lead: 'Oscar keeps the content plan, writes posts in your voice, publishes them to your channels and reads the results to decide what comes next. I run my own channels through it. A hosted version launches when 10 businesses are on the list.',
    metaTitle: 'Oscar: social media AI agent for Claude and ChatGPT — waitlist',
    metaDescription: 'Oscar is an AI agent that plans social content, writes posts in your voice, publishes to your channels and reads the analytics. Join the waitlist for the hosted version.',
    does: [
      { tag: 'STRATEGY', title: 'The content plan', points: ['Channels, topics and audiences: what, where, when and how often', 'Keeps a bank of your ideas and picks the most timely one', 'Updates the plan as results come in'] },
      { tag: 'CONTENT', title: 'Posts in your voice', points: ['Writes posts from your ideas and notes', 'Writes the brief for the video edit and checks the result', 'Uses what the analytics show is working'] },
      { tag: 'PUBLISHING', title: 'Publishes to your channels', points: ['YouTube, Instagram, TikTok and Facebook', 'At the times the plan sets for each channel', 'One place for every channel instead of four apps'] },
      { tag: 'ANALYTICS', title: 'Answers instead of reports', points: ['Ask how a channel or a post did, in plain language', 'Compares posts, topics and periods', 'Turns the results into changes to the plan'] },
    ],
    today: 'I run my own channels through Oscar: YouTube, Instagram, TikTok and Facebook. The YouTube tools are the most complete today. Tell me in the form which channels you run, so I know which to support first.',
    notYet: 'Oscar does not film for you, and replying to comments is not part of the first version.',
    fits: 'Owners and small teams who want to publish regularly without a social media manager.',
    noteLabel: 'Which channels do you run? (optional)', notePlaceholder: 'YouTube and Instagram, two videos a week',
    faqs: [
      { q: 'Which channels does Oscar publish to?', a: 'YouTube, Instagram, TikTok and Facebook. The waitlist answers tell me which channels to support first in the hosted version.' },
      { q: 'Does Oscar make the videos?', a: 'No. You film. Oscar plans, writes, prepares the edit brief, publishes and reads the results.' },
    ],
  },
];

export const agents: Agent[] = base.map((a) => {
  const price = a.slug === 'oscar' ? OSCAR_PRICE : `about ${PLANNED_PRICE} a month per business`;
  const faqs = shared(a.name, price);
  return {
    ...a,
    faqs: [...faqs.slice(0, 3), ...a.faqs, faqs[3]],
    ...(portraits as Record<string, { color: string; svg: string }>)[a.slug],
  };
});
