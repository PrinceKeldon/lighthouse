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
  // Remember+ (S3, 21 Dec 2026). All resurfacing copy lives here,
  // with the rest of the app's copy — no Remember+ strings hardcoded
  // in screens. Charter tone: noticing, not evaluating. The count
  // appears only as a plain-language fact inside a sentence ("12
  // times this month"), never on its own as a number to optimise;
  // there is no score, grade, rank, streak, or "improving/worsening"
  // anywhere in these lines. The strength name is the reader's own
  // (their strength names, not the library's).
  rememberPlus: {
    title: 'Remember+',
    // "Courage quietly appeared 12 times this month." — from
    // computeStrengthPattern; only ever rendered when the count
    // reaches the minimum in rememberPlus.ts, so 1–2 mentions never
    // produce a line.
    patternLine: (strengthName: string, count: number) =>
      `${strengthName} quietly appeared ${count} ${count === 1 ? 'time' : 'times'} this month.`,
    // The resurface lead-in. `when` comes from formatRelativeTime,
    // e.g. "6 months ago" — capitalised here because it starts the
    // sentence, and it always matches the entry's real date.
    resurfaceLead: (when: string) => `${when.charAt(0).toUpperCase()}${when.slice(1)} you wrote:`,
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
    // App lock (S8, 21 Dec 2026). FREE — a trust feature, not a
    // Plus feature (Daylio and Stoic both charge for theirs;
    // Lighthouse doesn't). Copy stays inside what the code actually
    // does (ADR-004): the lock is the phone's own PIN / pattern /
    // fingerprint, asked for on launch and on return from
    // background. It does NOT encrypt entries and does NOT change
    // what the server stores — the honesty note says so plainly.
    appLock: {
      title: 'App lock',
      description:
        'Ask for your phone’s PIN, pattern or fingerprint before Lighthouse opens. It uses your phone’s own lock — Lighthouse never sets or stores a PIN of its own, so there’s nothing extra to forget.',
      honestyNote:
        'This locks the door, not the words: it doesn’t encrypt your entries, and it doesn’t change what’s stored on the server.',
      promptMessage: 'Unlock Lighthouse',
      lockTitle: 'Lighthouse is locked',
      lockMessage: 'Use your phone’s PIN, pattern or fingerprint to open it.',
      unlockButton: 'Unlock',
      noLockTitle: 'No phone lock set up',
      noLockMessage:
        'This phone has no PIN, pattern or fingerprint set up, so there’s nothing for the app lock to ask for. Set one up in your phone settings, or turn the app lock off.',
      openSettingsButton: 'Open phone settings',
      turnOffButton: 'Turn app lock off',
      notNowButton: 'Not now',
      checkFailedTitle: 'Couldn’t check your phone lock',
      checkFailedMessage:
        'Lighthouse couldn’t tell whether this phone has a lock set up. The app lock stays off — please try again later.',
    },
    // Export as a trust signal (S6, 21 Dec 2026). FREE — not a Plus
    // feature: the point is that the user can leave with their words.
    // Copy stays inside what the code actually does (ADR-004): the
    // file is built on this phone and leaves it only through the
    // share sheet the user picks — nothing is uploaded by the export
    // itself, and nothing here claims encryption that Phase 2 has
    // not built yet.
    export: {
      title: 'Your entries',
      description:
        'Your words belong to you. Export everything you have written — plain text, Markdown or PDF — and send it wherever you choose. The file is made on this phone and leaves it only through the share sheet you pick. Nothing is uploaded anywhere.',
      textButton: 'Export as plain text',
      markdownButton: 'Export as Markdown',
      pdfButton: 'Export as PDF',
      emptyNote: 'Nothing to export yet — you haven’t written any entries. When you do, they’ll be here to take with you.',
      emptyTitle: 'Nothing to export yet',
      emptyMessage: 'You haven’t written any entries. When you do, they’ll be here to take with you.',
      unavailableTitle: 'Sharing isn’t available',
      unavailableMessage: 'This device can’t open a share sheet, so there’s nowhere to send the file.',
      errorTitle: 'Couldn’t export',
      errorMessage: 'Your entries couldn’t be exported right now. Nothing was sent anywhere. Please try again later.',
    },
  },
  // Letters to Tomorrow (S4, 21 Dec 2026). All letter copy lives here,
  // with the rest of the app's copy — no letter strings hardcoded in
  // screens. Charter tone throughout: plain, believable, no grand
  // claims, no urgency. Nothing here promises what the code cannot do:
  // "stays on this phone" is true (device-only storage, no server);
  // the notification is described as a tap on the shoulder, not a
  // guarantee, because the OS can delay or drop it — the letter
  // itself is what waits, in the app, regardless.
  letters: {
    title: 'Letters to Tomorrow',
    intro: 'Write a letter to yourself. It stays on this phone, and comes back on the day you choose.',
    privacyNote: 'Stays on this phone. Nothing is sent anywhere.',
    writeButton: 'Write a letter',
    openButton: 'Your letters',
    noLetters: 'Nothing waiting yet. When you write one, it will be here.',
    // "2 waiting · 1 arrived" — the Today card's one-line summary.
    // Dates are never shown on the Today card; the list shows them.
    countLine: (waiting: number, arrived: number) => {
      const parts: string[] = [];
      if (waiting > 0) parts.push(`${waiting} ${waiting === 1 ? 'letter' : 'letters'} on ${waiting === 1 ? 'its' : 'their'} way`);
      if (arrived > 0) parts.push(`${arrived} ${arrived === 1 ? 'has' : 'have'} arrived`);
      return parts.join(' · ');
    },
    listWaitingHeading: 'Still on its way',
    listArrivedHeading: 'Arrived',
    emptyList: 'No letters yet. The first one starts with a single line to yourself.',
    arrivesOn: (date: string) => `Arrives on ${date}`,
    arrivedOn: (date: string) => `Arrived on ${date}`,
    writtenOn: (date: string) => `Written on ${date}`,
    // Tapping a waiting letter: it is not readable yet, and the app
    // says so plainly instead of opening it early.
    waitingNote: (date: string) => `Still on its way — it arrives on ${date}.`,
    composeTitle: 'Write a letter',
    composePlaceholder: 'Dear me…',
    returnLabel: 'When should it come back?',
    choiceTomorrow: 'Tomorrow',
    choiceOneMonth: 'In one month',
    choiceOneYear: 'In one year',
    choiceBirthday: 'On a birthday',
    choiceDate: 'On a date',
    monthLabel: 'Month',
    dayLabel: 'Day',
    yearLabel: 'Year',
    saveButton: 'Send it on its way',
    emptyTextError: 'Write something first — even one line.',
    datePastError: 'Choose a day after today.',
    savedTitle: 'On its way.',
    savedWithPrompt: (date: string) => `It will come back on ${date}.`,
    savedWithoutPrompt: (date: string) =>
      `It will be waiting here on ${date}. Notifications are off, so it will not tap you on the shoulder — come back and find it here.`,
    backToLetters: 'Back to your letters',
    keepButton: 'Keep it',
    letGoButton: 'Let it go',
    letGoTitle: 'Let this letter go?',
    letGoMessage: 'This deletes the letter. There is no copy anywhere else — once it is gone, it is gone.',
    // The return notification body. It never contains letter text —
    // only that a letter is waiting. One prompt, on the return date,
    // no repeat.
    notificationBody: 'A letter from you is waiting in Lighthouse.',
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
