// Agents with a page at /agents/<slug>/. One entry = one page.
import portraits from './agentPortraits.json';
import { SOLO_PRICE } from './solo';

export interface Agent {
  slug: string; name: string; role: string; short: string;
  title: string; titleAccent: string; lead: string;
  metaTitle: string; metaDescription: string;
  does: { tag: string; title: string; points: string[] }[];
  today: string; notYet: string; fits: string;
  // How the agent is offered in Growth Control Solo.
  solo: { status: 'included' | 'addon'; text: string };
  // A live demo of the agent's own interface, running on synthetic data.
  demo?: { src: string; title: string; text: string; points: string[] };
  // An illustrated conversation: how the agent answers inside the customer's own AI chat.
  chat?: { title: string; text: string; turns: { you: string; tool: string; reply: string[]; list?: string[]; close?: string }[] };
  faqs: { q: string; a: string }[];
  color: string; svg: string;
}

// Agents are offered as part of Growth Control Solo (src/data/solo.ts). Oscar is also an app of its own, with its own waitlist.
const shared = (a: { name: string; slug: string; solo: Agent['solo'] }) => [
  { q: `How do I get ${a.name}?`, a: `I offer ${a.name} only as part of Growth Control Solo. ${a.solo.text}` },
  { q: 'What does it cost?', a: `Growth Control Solo costs ${SOLO_PRICE}. Seven agents and your website are included. Add-ons are priced separately. Joining the pilot list is free, and no card is needed.` },
  { q: 'When can I start?', a: 'Not yet. I am checking demand before building the full version. Join the pilot list, and I will email you if your business fits the pilot.' },
  { q: 'How do I use it?', a: 'You connect your own AI assistant, such as Claude, ChatGPT or Muse, and talk to it in plain language, by text or by voice. We set it up together on a call.' },
];
const oscarApp = [
  { q: 'How do I get Oscar?', a: 'Join the waitlist on oscar.gcsolo.com. Oscar is an iPhone app of its own, and you do not need Growth Control Solo to use it. It will also be an add-on in Growth Control Solo.' },
  { q: 'What does it cost?', a: '$99 a month, on its own or as an add-on in Growth Control Solo. Joining the waitlist is free, and no card is needed.' },
  { q: 'When can I start?', a: 'Not yet. Oscar is invite-only and is not in the App Store. I will email you when there is a place.' },
  { q: 'How do I use it?', a: 'You record one answer on your iPhone. Oscar prepares the videos and posts, and you approve each one before it goes out.' },
];
const owner = (name: string) => ({ q: 'Who is behind it?', a: `I am Yaro Korets. ${name} is one of the agents that run my own companies.` });

const base: Omit<Agent, 'color' | 'svg'>[] = [
  {
    slug: 'hunter', name: 'Hunter', role: 'Paid ads agent',
    solo: { status: 'included', text: 'Hunter is included in the plan, and you run it yourself. For $200 a month more, a top marketer reviews its work twice a month: approves or rejects each hypothesis and explains why. Your ad budget is paid separately.' },
    short: 'Researches, builds and manages search and social ad campaigns within the budgets you set.',
    title: 'A paid ads agent you run from', titleAccent: 'Claude or ChatGPT.',
    lead: 'Hunter researches your market, proposes a strategy, then builds and manages your ad campaigns within the budgets you set. It runs the advertising for my own companies.',
    metaTitle: 'Hunter: paid ads AI agent for Claude and ChatGPT | Yaro Korets',
    metaDescription: 'Hunter is an AI agent that researches, builds and manages paid ad campaigns within your budgets. Included in Growth Control Solo.',
    does: [
      { tag: 'RESEARCH', title: 'Research and strategy', points: ['Studies your services, prices and competitors', 'Proposes which service to sell, at what price, on which platform', 'Nothing launches until you approve the strategy'] },
      { tag: 'BUILD', title: 'Campaigns and ads', points: ['Builds campaigns, ad groups, keywords and ad copy', 'Works within the approved strategy and your budgets', 'Blocks the platforms’ auto-applied recommendations'] },
      { tag: 'RUN', title: 'Monitoring and changes', points: ['Watches spend, search terms and tracking every day', 'Pauses what fails and shifts budget to what works', 'Changes that affect money or strategy wait for your approval'] },
      { tag: 'REPORT', title: 'Hypotheses, not just dashboards', points: ['Sends hypotheses you accept or reject', 'Targets specific leads: which service, at what price, from where', 'Every action is logged'] },
    ],
    today: 'In my companies Hunter works with Google Ads, Microsoft Ads, Meta, ChatGPT ads, Pinterest and Yelp.',
    notYet: 'Video creatives are not included yet: video costs more and gives you less control over the result, so it comes later. A video generation service such as Higgsfield can be connected for it. Image ads: Hunter puts your images into ads and tests them against each other, and generating the images itself is being added now.',
    fits: 'Owner-led businesses that advertise without a dedicated marketer. My view: under roughly $200K a year in ad spend, an owner plus an agent that reports every week is enough.',
    demo: {
      src: '/hunter-demo/', title: 'The dashboard you get',
      text: 'This is Hunter’s own dashboard, running here on synthetic data. Click around: approve a decision, open a campaign, switch to Activity.',
      points: ['Needs you: decisions waiting for your team, each with Hunter’s recommendation and what it changes', 'Experiments: the hypothesis, the goal, where it stands today and which way it leans', 'Results across platforms, then each campaign on its own', 'Activity: every change to the ad accounts, with who asked and who approved'],
    },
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
    slug: 'marco', name: 'Marco', role: 'Partner outreach agent',
    solo: { status: 'addon', text: 'Marco is planned as an add-on for $59 a month. It writes to up to 300 businesses a month, up to 3 emails each.' },
    short: 'Finds businesses that could send you clients, writes to them in your voice and hands you the replies.',
    title: 'An agent that writes to businesses that', titleAccent: 'could send you clients.',
    lead: 'A good wedding planner can bring a photographer several jobs a year. Marco finds planners, venues, caterers and other businesses that already serve your clients, writes each one a short personal email and hands you the replies.',
    metaTitle: 'Marco: AI agent that finds referral partners | Yaro Korets',
    metaDescription: 'Marco is an AI agent that finds businesses that could send you clients, writes them short personal emails and sorts the replies. Planned as an add-on in Growth Control Solo.',
    does: [
      { tag: 'PARTNERS', title: 'Finds who to write to', points: ['Looks for local businesses that serve the same clients you do', 'Photographers: planners, venues, makeup artists', 'Rentals: event agencies, caterers, venues'] },
      { tag: 'MESSAGE', title: 'Short emails in your voice', points: ['Reads about each business before writing', 'Up to 3 emails to each business, then it stops', 'You agree on the message once, Marco does the rest'] },
      { tag: 'REPLIES', title: 'Reply triage', points: ['Reads replies and flags the interested ones', 'Interested: the conversation is handed to you', 'Not interested: removed from the list'] },
      { tag: 'SENDING', title: 'Protects your email', points: ['Sends from a separate domain, not your main one', 'Warm-up first, then a steady daily volume', 'Invalid and unknown addresses are removed before sending'] },
    ],
    today: 'Today Marco runs business email outreach for my own companies. Partner search for one-person businesses is planned on the same base.',
    notYet: 'Marco does not write to private individuals, only to businesses in your niche, and each email is personal. It starts small: the first weeks go into warming up the sending domain.',
    fits: 'People whose clients come through other businesses: photographers, event and rental services, and others who live on referrals.',
    faqs: [
      { q: 'Does Marco guarantee partners?', a: 'No. Marco does the work: finds suitable businesses, writes to each one personally and hands you the replies. Whether a partnership starts depends on them and on your offer.' },
      { q: 'Can I turn Marco on and off?', a: 'Yes. Marco works best in waves: turn it on before your season, and turn it off when you have enough conversations. You pay only for the months it is on. Start a few weeks early, because the sending domain needs time to warm up.' },
      { q: 'Will Marco send from my main domain?', a: 'No. Outreach is sent from a separate domain set up for it, so your main domain’s reputation is not at risk.' },
      { q: 'Does Marco answer partners by itself?', a: 'It sorts replies and prepares answers. Anything that states a fact, a price or a promise waits for your approval.' },
    ],
  },
  {
    slug: 'figaro', name: 'Figaro', role: 'Lead response agent',
    solo: { status: 'included', text: 'Figaro follows up with leads and answers calls and SMS on your business number. The plan includes 30 minutes of AI calls per month. Extra minutes cost $0.29 each. SMS is billed separately.' },
    short: 'Answers new inquiries from Yelp, website forms, calls and texts, and follows up until there is an answer.',
    title: 'A lead response agent that answers', titleAccent: 'every inquiry.',
    lead: 'Figaro answers new inquiries from Yelp, your website, calls and texts within minutes, keeps the follow-up going and records everything in the CRM. It handles inquiries for my own company.',
    metaTitle: 'Figaro: lead response AI agent for Claude and ChatGPT | Yaro Korets',
    metaDescription: 'Figaro is an AI agent that answers inquiries from Yelp, website forms, calls and texts, follows up and keeps the CRM current. Part of Growth Control Solo.',
    does: [
      { tag: 'RESPONSE', title: 'First answer in minutes', points: ['Yelp requests and website forms', 'Calls and text messages', 'A voice agent on the phone'] },
      { tag: 'FOLLOW-UP', title: 'Follow-up that does not stall', points: ['Follows up with people who went quiet', 'You see every conversation in one place', 'Only you make promises to a customer'] },
      { tag: 'RECORD', title: 'Everything in the CRM', points: ['Each inquiry becomes a contact and a deal', 'Messages and call notes are attached', 'Tells you when a customer is ready to be invoiced'] },
      { tag: 'REVIEWS', title: 'Reviews after the job', points: ['Asks for a Google review after the job is done', 'Tells you when a new review comes in', 'No review request before the work is finished'] },
    ],
    today: 'Figaro is in early access. Today it handles Stretch Tent’s inquiries from Yelp, website forms, calls and texts, with a voice agent and the CRM, in English.',
    notYet: 'Figaro does not set prices or send invoices. Money decisions and promises to a customer stay with the owner.',
    fits: 'Local service businesses where the first company to answer usually gets the job: rentals, home services, contractors.',
    faqs: [
      { q: 'Does the customer know they are talking to an AI agent?', a: 'Yes. My agents introduce themselves and sign their messages by name. The customer sees who did the work.' },
      { q: 'Which languages does Figaro speak?', a: 'English today.' },
    ],
  },
  {
    slug: 'oscar', name: 'Oscar', role: 'Social media agent',
    solo: { status: 'addon', text: 'Oscar is an iPhone app with its own waitlist. It costs $99 a month. It will also be an add-on in Growth Control Solo.' },
    short: 'Plans your content, writes the posts, publishes them to your channels and learns from the results.',
    title: 'A social media agent that plans, writes and', titleAccent: 'publishes.',
    lead: 'Oscar keeps the content plan, writes posts in your voice, publishes them to your channels and reads the results to decide what comes next. I run my own channels through it.',
    metaTitle: 'Oscar: social media AI agent for Claude and ChatGPT | Yaro Korets',
    metaDescription: 'Oscar is an AI agent that plans social content, writes posts in your voice, publishes to your channels and reads the analytics. $99 a month. Join the waitlist.',
    does: [
      { tag: 'STRATEGY', title: 'The content plan', points: ['Channels, topics and audiences: what, where, when and how often', 'Keeps a bank of your ideas and picks the most timely one', 'Updates the plan as results come in'] },
      { tag: 'CONTENT', title: 'Posts in your voice', points: ['Writes posts from your ideas and notes', 'Writes the brief for the video edit and checks the result', 'Uses what the analytics show is working'] },
      { tag: 'PUBLISHING', title: 'Publishes to your channels', points: ['YouTube, Instagram, TikTok and Facebook', 'At the times the plan sets for each channel', 'One place for every channel instead of four apps'] },
      { tag: 'ANALYTICS', title: 'Answers instead of reports', points: ['Ask how a channel or a post did, in plain language', 'Compares posts, topics and periods', 'Turns the results into changes to the plan'] },
    ],
    today: 'I run my own channels through Oscar: YouTube, Instagram, TikTok and Facebook. The YouTube tools are the most complete today.',
    notYet: 'Oscar does not film for you, and replying to comments is not part of the first version.',
    fits: 'Owners and small teams who want to publish regularly without a social media manager.',
    faqs: [
      { q: 'Which channels does Oscar publish to?', a: 'Oscar prepares videos for Instagram, YouTube and TikTok, and posts for LinkedIn, Facebook, X and Threads. You approve each one.' },
      { q: 'Does Oscar make the videos?', a: 'You film, and Oscar edits. It cuts pauses and repeats, adds captions and makes a version for each video platform.' },
    ],
  },
];

export const agents: Agent[] = base.map((a) => ({
  ...a,
  faqs: [...(a.slug === 'oscar' ? oscarApp : shared(a)), ...a.faqs, owner(a.name)],
  ...(portraits as Record<string, { color: string; svg: string }>)[a.slug],
}));
