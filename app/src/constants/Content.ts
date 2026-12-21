// All user-facing affirmation copy lives here, in one place — no
// affirmation strings are hardcoded in screens. Screens read
// CONTENT.lighthouses (via pickLighthouseOfDay) and CONTENT.today.
//
// Believability rule (Wood, Perunovic & Lee 2009; see
// docs/15-believable-affirmations-s2.md): affirmations must be
// specific, not global, and inside the reader's latitude of
// acceptance — no grand absolutist claims ("always", "everything",
// "every day"). When a line is too big to believe on a hard day,
// each lighthouse carries a pre-written `smaller` variant: a
// smaller, truer version of the same line, never a bigger claim,
// never generated on the fly.
//
// i18n note (S7, German library, is a later item): German variants
// belong here too, as parallel fields per lighthouse (e.g.
// `reminderDe`, `smallerDe`, `reflectionDe`) with the screens
// reading the active locale's field and falling back to English.
// Do not split affirmation text across screens or locales files.
export const CONTENT = {
  today: {
    reflectionPrompt: "Has there been a moment recently that reminds you this might already be true?",
    // "Too big to believe today?" — the quiet control on the Today
    // screen (and Explore detail) that swaps the reminder for the
    // lighthouse's pre-written `smaller` variant. One tap, no guilt,
    // no tracking: it is plain component state, never stored.
    tooBigLabel: 'Too big to believe today?',
    backToFirstLabel: 'Back to the first line',
  },
  onboarding: {
    prompt: "What's one thing you've done, even once, that you're quietly proud of?",
  },
  strengths: {
    defaultStrengths: [
      { id: '1', name: 'Patience', count: 3 },
      { id: '2', name: 'Courage', count: 5 },
    ],
    emptyStateText: "A quiet place for moments that remind you you were patient. When one arrives, it'll feel right at home.",
  },
  settings: {
    version: 'v0.1',
    subscription: {
      label: 'Current Plan',
      supportButton: 'Support Lighthouse',
      supportNote: 'Lighthouse Plus unlocks deeper practice tools and supports the mission. The core experience is always free.',
      restoreButton: 'Restore purchases',
      manageButton: 'Manage or cancel subscription',
      cancelNote: 'You can cancel anytime in the Play Store — nothing here will ever charge you without you choosing it. No trial, no surprise renewal.',
      notAvailableTitle: 'Not available yet',
      notAvailableMessage:
        'Lighthouse Plus isn’t available to buy yet. When it is: $1.99 a month or $19 a year — no trial, and you can cancel anytime in the Play Store. We’ll let you know the moment it’s here.',
      restoreFoundTitle: 'Welcome back',
      restoreFoundMessage: 'Your purchases were restored. Your plan is now ',
      restoreNothingTitle: 'Nothing to restore',
      restoreNothingMessage: 'No purchases were found for this account. If you bought Lighthouse Plus with a different account, sign in with that one and try again.',
      manageUnavailableMessage: 'Couldn’t open the Play Store subscriptions page. You can also cancel from the Play Store app, under Payments & subscriptions.',
    },
    // Random reflection reminders (closed-test issue 3, Milestone 1).
    // Plain-language copy, kept with the rest of the app's copy. The
    // notification itself reuses CONTENT.lighthouses[].reminder — no
    // new copy is needed for the prompt itself.
    reminders: {
      title: 'Reflection reminders',
      description: 'Remind me to reflect, once a day, at a random time inside hours I choose. Nothing else.',
      fromLabel: 'From',
      toLabel: 'To',
      enabledNote: 'At most one gentle prompt a day. Nothing is sent anywhere — reminders are scheduled on this phone only.',
      permissionDeniedTitle: 'Notifications are off',
      permissionDeniedMessage:
        'To get a daily reflection prompt, turn notifications on for Lighthouse in your phone settings. Nothing else will ever be sent.',
    },
  },
  // Lite Explore Lighthouses — a curated entry point into the same
  // Strength/Entry mechanic that already exists elsewhere in the app.
  // Not a new data model, not a new object type — just a themed doorway
  // into it. See docs/13-explore-lighthouses-vision.md for the fuller
  // vision this was deliberately scoped down from.
  lighthouses: [
    {
      name: 'Hope',
      reminder: "You've found your way through dark days before.",
      reflection: "What's kept you moving forward, even a little?",
      smaller: 'You got through yesterday.',
    },
    {
      name: 'Rest',
      reminder: "You don't have to earn stillness.",
      reflection: 'What would it feel like to stop, just for a moment?',
      smaller: 'Even one quiet breath counts.',
    },
    {
      name: 'Beginning Again',
      reminder: 'Today can be a beginning, even a small one.',
      reflection: 'When have you started over before?',
      smaller: 'A beginning can be one small step.',
    },
    {
      name: 'Self Worth',
      reminder: "Your worth isn't something you earn.",
      reflection: "What's something about you that doesn't depend on what you do?",
      smaller: "You don't have to prove anything right now.",
    },
    {
      name: 'Quiet Courage',
      reminder: "Courage isn't always loud.",
      reflection: 'When did you quietly keep going, even when no one noticed?',
      smaller: 'Quietly keeping going counts too.',
    },
    {
      name: 'Peace',
      reminder: 'Not everything needs solving right now.',
      reflection: 'What would it feel like to set this down for a moment?',
      smaller: "This one moment doesn't need an answer.",
    },
    {
      name: 'Love',
      reminder: 'Start with love, even a little.',
      reflection: 'Who or what have you loved well, even imperfectly?',
      smaller: 'One kind thought is a start.',
    },
    {
      name: 'Growth',
      reminder: "Little by little, you've grown.",
      reflection: "What's different about you now than a year ago?",
      smaller: 'One small change is still growth.',
    },
    {
      name: 'Let Go',
      reminder: 'You can set something down, even for a moment.',
      reflection: 'Is there something you\'ve been carrying that you could set down?',
      smaller: 'You can pause carrying it, just for now.',
    },
    {
      name: 'Gratitude',
      reminder: 'Notice one small good thing, already here.',
      reflection: "What's something ordinary today that you're glad happened?",
      smaller: 'Something ordinary today went alright.',
    },
  ],
};
