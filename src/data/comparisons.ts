// Editorial examples in USD. Validate against the calculator when changing assumptions.
export const guides = {
  "social": {
    "summary": "For 12 posts a month, Oscar would need to save just over 33 minutes per post to cover the extra $3,180 in first-year costs. In this example the team saves 45 minutes per post, worth $1,140 a year after fees.",
    "questions": [
      [
        "Can I keep my social media scheduler?",
        "Yes. Buffer already lets a team review drafts before they enter the queue. If approvals are the bottleneck, try that feature first. I use Oscar when one shoot needs a different script, caption and call to action for each channel."
      ],
      [
        "How do I tell which posts led to inquiries?",
        "Give each post a distinct campaign link. Match the link to completed forms and count each inquiry once. Keep untagged visits separate so a popular post gets credit only for leads you can trace."
      ]
    ],
    "source": "Buffer · Drafts and approvals",
    "url": "https://support.buffer.com/en-us/articles/requesting-approval-and-approving-draft-posts-57li7M8tDA"
  },
  "booking": {
    "summary": "At 80 bookings a month, saving four minutes per booking covers the extra $2,410 in the first year. The example saves 11 staff hours a month, worth $2,870 a year after fees.",
    "questions": [
      [
        "Do I need AI to leave time between appointments?",
        "Google Calendar can reserve a buffer between appointments. I’d add a coordinator if staff still have to check eligibility, chase missing information or choose the right specialist before offering a slot."
      ],
      [
        "How do I test a reschedule?",
        "Try moving a test visit to a slot that someone else just took. The original reservation should stay in place. Then complete a valid move and check that only the new time appears in the calendar, CRM and reminder."
      ]
    ],
    "source": "Google Calendar · Availability and buffers",
    "url": "https://support.google.com/calendar/answer/11423292?hl=en"
  },
  "documents": {
    "summary": "At 100 client files a month, the agent needs to save more than 3 minutes 7.5 seconds per file to recover the extra $2,500 in setup costs within a year. At six minutes saved per file, the first-year benefit is $2,300.",
    "questions": [
      [
        "Do I need to replace my client portal?",
        "Start with the checklist in your portal. TaxDome, for example, shows which requested items are missing. Test whether your team still needs to open every file to verify the employer and year before adding an agent."
      ],
      [
        "How can I compare accuracy across tools?",
        "Give each tool the same 20 fictional cases. Make five incomplete and keep the answer key separate. Count how often it marks an incomplete case ready. Even one miss in five is a reason to keep human review."
      ]
    ],
    "source": "TaxDome · Document checklists",
    "url": "https://help.taxdome.com/article/document-checklist-management"
  }
} as const;
