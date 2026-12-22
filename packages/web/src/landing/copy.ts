/** Every line on the landing page, so the words can change without touching layout. */
export const Copy = {
  hero: {
    title: ["The dog park is better", "with company."],
    lead: "See who’s going to your dog park and when. Pick a time and say which dogs you’ll bring.",
    action: "See how it works",
    note: "Coming soon",
  },
  steps: {
    title: ["A shared schedule", "for your dog park."],
    items: [
      {
        picture: "park",
        title: "Find your park",
        detail: "Choose your dog park to see today’s schedule. No\u00a0account needed to look.",
      },
      {
        picture: "visit",
        title: "Plan your visit",
        detail: "See which dogs are going, then join them. You can change your plans at any time.",
      },
    ],
  },
  footer: "© 2026",
} as const;
