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
// i18n (S7, docs/20-german-localisation-s7.md): German variants live
// here too, in two places, and nowhere else:
// - Per lighthouse, as parallel fields (`nameDe`, `reminderDe`,
//   `reflectionDe`, `smallerDe`) — the S2 sketch. The German lines
//   are WRITTEN in German, not translated from the English ones;
//   they do the same job in German words. The believability rule
//   applies to them exactly as it does to the English lines, and
//   each one carries its check in docs/20.
// - For everything else, as CONTENT_DE below: the same shape as
//   CONTENT, in German. `resolveContent` (src/lib/locale.ts) merges
//   it over English, so any German string that is missing falls back
//   to the English one, field by field. Screens never read CONTENT
//   directly for localised copy — they use `useContent()`; code
//   outside React uses `getContent()`.
// Do not split affirmation text across screens or locales files.
// Screens also read CONTENT.ui for every other user-facing string
// (buttons, placeholders, accessibility labels) — no hardcoded UI
// strings in screens.
export type LighthouseEntry = {
  name: string;
  reminder: string;
  reflection: string;
  smaller: string;
  /** German library (S7): written in German, not translated. Each
   *  field falls back to its English line when absent. */
  nameDe?: string;
  reminderDe?: string;
  reflectionDe?: string;
  smallerDe?: string;
};

/** One lighthouse entry after locale resolution (src/lib/locale.ts):
 *  `name` stays the stable English strength key; `displayName` is
 *  the localised name screens show. This is the shape
 *  `useContent().lighthouses` and `pickLighthouseOfDay()` return. */
export type ResolvedLighthouse = {
  name: string;
  displayName: string;
  reminder: string;
  reflection: string;
  smaller: string;
};

export type LocalizedContent = Omit<typeof CONTENT, 'lighthouses'> & {
  lighthouses: ResolvedLighthouse[];
};

/** Deep partial, for CONTENT_DE: functions stay whole (a German
 *  function replaces the English one), objects merge per field. */
export type DeepPartial<T> = T extends (...args: never[]) => unknown
  ? T
  : T extends object
    ? { [K in keyof T]?: DeepPartial<T[K]> }
    : T;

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
  // Home-screen widget (S7): the two labels and the evidence line
  // the native provider renders come from the payload, so they
  // follow the locale. English is the fallback for payloads
  // composed before S7 (see plugins/with-lighthouse-widget).
  widget: {
    rememberLabel: 'REMEMBER',
    evidenceLabel: 'EVIDENCE',
    evidenceLine: (lighthouseName: string, count: number) =>
      `${lighthouseName} — recognised ${count} ${count === 1 ? 'time' : 'times'}`,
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
    // Language (S7): the picker in Settings. The option labels stay
    // in their own language — "Deutsch" / "English" — as is standard;
    // everything else on the screen follows the choice.
    language: {
      title: 'Language',
      note: 'The language of the app. Affirmations and all text switch with it.',
      german: 'Deutsch',
      english: 'English',
    },
    subscription: {
      label: 'Current Plan',
      tierFree: 'Free',
      tierPlus: 'Plus',
      tierFounding: 'Founding Supporter',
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
      cancelLabel: 'Cancel',
      fallbackLabel: 'Use phone PIN',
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
      // The exported file itself (S7): the title line and the header
      // follow the locale, like the rest of the app. The date inside
      // `exportedLine` comes from formatLocalDate, which already
      // follows the device locale.
      fileTitle: 'My Lighthouse entries',
      exportedLine: (count: number, date: string) =>
        `Exported ${date} · ${count} ${count === 1 ? 'entry' : 'entries'}`,
    },
    // Community (Kamkunji, v1, 22 Dec 2026). Settings → Community is
    // where the community identity lives: the pseudonym, the country
    // opt-in, and the public profile. All three are off by default
    // and each is chosen separately — nothing here is linked to the
    // private entries, and the copy says so.
    community: {
      title: 'Community',
      description:
        'Kamkunji is the gathering — people practising together, in the open. Your community name is a pseudonym, never your real name, and it is never linked to your private entries.',
      pseudonymLabel: 'Your name in the gathering',
      pseudonymHint: 'A pseudonym, not your real name. 2–24 characters.',
      pseudonymPlaceholder: 'e.g. Quiet Oak',
      saveButton: 'Save',
      savedMessage: 'Saved. Your community name is ',
      countryTitle: 'Country circle',
      countryHint:
        'Optional, and picked by you — never from your location. Joining a country circle puts you with people practising in the same country and language.',
      countryNone: 'No country — global only',
      countryGermany: 'Germany',
      countryKenya: 'Kenya',
      profileTitle: 'Public profile',
      profileHint:
        'For those who wish to be public: a creator page showing only what you choose to share. Off by default, and revoking it unpublishes the page.',
      profileComingNote:
        'The public page itself is still being built — your profile is saved here so it is ready when the page ships. Sharing a card already works today, with or without a profile.',
      handleLabel: 'Handle',
      handleHint: 'Lowercase letters, numbers and dashes, 3–24 characters.',
      displayNameLabel: 'Display name',
      bioLabel: 'Bio',
      linksLabel: 'Links to your social profiles (one per line)',
      enableProfileLabel: 'Make my profile public',
      revokeButton: 'Revoke public profile',
      revokedMessage: 'Your public profile is off. Nothing about you is public.',
      leaveTitle: 'Leave the community',
      leaveButton: 'Leave Kamkunji',
      leaveMessage:
        'This deletes your pseudonym, your country choice and your joined circles from this phone, and revokes your public profile. Posts you already sent are anonymous daily posts — they carry no name and disappear at the midnight reset.',
      leaveConfirm: 'Leave',
      leftMessage: 'You have left the gathering. You can join again any time.',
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
  // Every other user-facing string in the app (S7): buttons,
  // placeholders, section titles, accessibility labels and hints
  // that used to be hardcoded in screens. Screens read these through
  // `useContent().ui` — nothing the user can read is a literal in a
  // screen file. The privacy / terms documents themselves are the
  // one exception: long legal text, translated separately (see
  // docs/20-german-localisation-s7.md, open items).
  ui: {
    common: {
      cancel: 'Cancel',
      save: 'Save',
      close: 'Close',
      back: 'Back',
      errorTitle: 'Error',
      loading: 'Loading...',
      saveFailed: "That didn't save — mind trying again in a moment?",
      storeError: 'Could not reach the store. Please try again later.',
      purchasesError: 'Could not check your purchases. Please try again later.',
      deleteError: 'Could not delete account. Please try again later.',
      settingError: 'Could not change that setting. Please try again later.',
    },
    welcome: {
      // Keldon's exact first-page wording (21 Dec 2026): both lines
      // together, as the headline. The opening animation fades them
      // in one after the other, beneath the lighthouse mark.
      headlineLine1: 'An affirmation app',
      headlineLine2: 'a wellbeing companion',
      supporting:
        'One gentle line each morning — and proof from your own life that it might already be true.',
      continueA11y: 'Continue to Lighthouse',
      continueHint: 'Tap anywhere to continue',
    },
    onboarding: {
      introTitle: 'Welcome to Lighthouse',
      introBody:
        'Lighthouse is an affirmation app and a wellbeing companion — one gentle line each morning, and a small daily habit of noticing the proof, already in your life, that it might be true.',
      step1:
        '1️⃣  Begin: each morning starts with a gentle affirmation — small and specific, written to be believed.',
      step2:
        '2️⃣  Reflect: capture one small piece of evidence from today — something you did, survived, or noticed.',
      step3:
        '3️⃣  Remember: Lighthouse keeps it, and shows it back to you later — moments from your own life, reminding you who you already are.',
      introClose: 'No right answers. Just you, noticing you.',
      tryItButton: "Let's try it",
      entryPlaceholder: 'Write it here...',
      entryA11y: "One thing you're quietly proud of",
      continueButton: 'Continue',
      continueA11y: 'Continue to naming your strength',
      strengthTitle: 'What does this say about you?',
      strengthSub: 'Pick one, or name your own.',
      starterSuggestions: ['Courage', 'Patience', 'Showing Up'],
      ownPlaceholder: 'Or name your own...',
      ownA11y: 'Name your own strength',
      finishA11y: 'Finish and open Lighthouse',
    },
    today: {
      eyebrow: 'TODAY',
      reminderCardLabel: "Today's Reminder",
      reflectButton: 'Reflect',
      reflectA11y: "Reflect on today's reminder",
      reflectTitle: 'Reflect',
      reflectPlaceholder: 'Share a moment...',
      reflectionA11y: 'Your reflection',
      cancelA11y: 'Cancel, discard this reflection',
      saveReflectionButton: 'Save Reflection',
      saveReflectionA11y: 'Save reflection',
      rememberTitle: 'Remember',
      evidenceTitle: 'Evidence',
      evidenceCountLine: (count: number) =>
        `Recognised ${count} ${count === 1 ? 'time' : 'times'}`,
      footerLine: (count: number) =>
        `You have quietly returned here ${count} ${count === 1 ? 'time' : 'times'}.\nEvery one of them mattered.`,
    },
    strengths: {
      title: 'Your Strengths',
      addButton: '+ New Entry',
      addA11y: 'Add a new entry',
      exploreCard: '✦ Explore Lighthouses',
      exploreA11y: 'Explore Lighthouses',
      backButton: '← Back to Strengths',
      backA11y: 'Back to Strengths',
      noEntries: 'No entries yet',
      entriesCount: (count: number) => `${count} ${count === 1 ? 'entry' : 'entries'}`,
      entryA11y: (name: string, count: number) =>
        `${name}, ${count} ${count === 1 ? 'entry' : 'entries'}`,
      modalTitle: 'Log a Moment',
      fieldLabel: 'Which Strength does this belong to?',
      strengthPlaceholder: 'e.g. Patience, Courage...',
      strengthA11y: 'Which strength does this belong to',
      entryPlaceholder: 'What happened?',
      entryFieldA11y: 'What happened',
      cancelA11y: 'Cancel, discard this entry',
      saveA11y: 'Save entry',
      shareButton: 'Share',
      shareStrengthA11y: (name: string) => `Share ${name}`,
      shareEntryA11y: 'Share this moment',
      shareEntrySubline: (name: string) => `A moment of ${name}`,
    },
    explore: {
      title: 'Explore Lighthouses',
      closeA11y: 'Close Explore Lighthouses',
      subtitle: 'Places to visit, not a list to finish.',
      backButton: '← All Lighthouses',
      backA11y: 'Back to all Lighthouses',
      rememberTitle: 'Remember',
      evidenceTitle: 'Evidence',
      evidenceLine: (name: string, count: number) =>
        `You've recognized ${name} ${count} ${count === 1 ? 'time' : 'times'}.`,
      reflectionTitle: 'Reflection',
      savedText: 'Saved. Thank you for noticing.',
      reflectionPlaceholder: "Write it here, if you'd like...",
      reflectionA11y: 'Your reflection',
      saveButton: 'Save',
      saveA11y: 'Save reflection',
    },
    settings: {
      notificationsTitle: 'Notifications',
      privacyTitle: 'Privacy',
      subscriptionTitle: 'Subscription',
      dangerTitle: 'Danger Zone',
      deleteButton: 'Delete Account & Data',
      deleteA11y: 'Delete account and all data',
      deleteHint: 'Permanently deletes your account, entries and strengths. This cannot be undone.',
      deleteTitle: 'Delete Account',
      deleteMessage:
        'Are you absolutely sure? This will permanently delete all your entries and strengths. This action cannot be undone.',
      deleteConfirm: 'Delete Everything',
      comingSoonNote:
        'Lighthouse+ is on its way — deeper reflection tools, built the same quiet way as everything here. No rush; we’ll let you know.',
      privacyLink: 'Privacy Policy',
      termsLink: 'Terms of Service',
      remindersA11y: 'Reflection reminders',
      remindersHint: 'One quiet prompt a day, at a random time inside hours you choose',
      appLockA11y: 'App lock',
      appLockHint: "Ask for your phone's PIN, pattern or fingerprint before Lighthouse opens",
      earlierStartA11y: 'Earlier start hour',
      laterStartA11y: 'Later start hour',
      earlierEndA11y: 'Earlier end hour',
      laterEndA11y: 'Later end hour',
      exportTextA11y: 'Export entries as plain text',
      exportTextHint: 'Opens the share sheet with all your entries as a text file',
      exportMdA11y: 'Export entries as Markdown',
      exportMdHint: 'Opens the share sheet with all your entries as a Markdown file',
      exportPdfA11y: 'Export entries as PDF',
      exportPdfHint: 'Opens the share sheet with all your entries as a PDF file',
      supportA11y: 'Support Lighthouse',
      restoreA11y: 'Restore purchases',
      manageA11y: 'Manage or cancel subscription in the Play Store',
      currentPlanLoading: 'Current plan: loading',
      currentPlan: (tier: string) => `Current plan: ${tier}`,
    },
    letters: {
      closeA11y: 'Close letters',
      backA11y: 'Back to your letters',
      arrivedA11y: (date: string) => `Letter arrived ${date}`,
      arrivingA11y: (date: string) => `Letter arriving ${date}`,
      birthdayMonthA11y: 'Birthday month',
      birthdayDayA11y: 'Birthday day',
      returnDayA11y: 'Return day',
      returnMonthA11y: 'Return month',
      returnYearA11y: 'Return year',
      letterA11y: 'Your letter',
    },
    tabs: {
      today: 'Today',
      strengths: 'Strengths',
      kamkunji: 'Kamkunji',
      settings: 'Settings',
    },
    // Kamkunji — the gathering (v1, 22 Dec 2026). The tab title is
    // just "Kamkunji"; the subtitle carries the meaning ("the
    // gathering") at first, so a German-first audience gets it.
    kamkunji: {
      title: 'Kamkunji',
      subtitle: 'the gathering',
      promise:
        'A gathering of empathy, of being seen and heard. Three promises: no advice as diagnosis, no crisis counselling by peers — if someone is in crisis, we point them to care, not to opinions — and kindness first. Your posts are anonymous: they carry your pseudonym, never your real name, and never a word from your private entries.',
      pseudonymPlaceholder: 'Choose a pseudonym…',
      pseudonymA11y: 'Your pseudonym in the gathering',
      suggestButton: 'Suggest one for me',
      suggestA11y: 'Suggest a pseudonym',
      joinButton: 'Join the gathering',
      joinA11y: 'Join Kamkunji',
      joinNote:
        'Joining is free and opt-in. Your pseudonym lives on this phone and is never linked to your private entries. You can leave any time.',
      joinError: {
        'too-short': 'Two characters at least — even a short name needs something to hold on to.',
        'too-long': 'Twenty-four characters at most, please.',
        characters: 'Letters, numbers, spaces and dashes only.',
        'looks-personal': 'That looks like an email or a number — pick a name that is not you on paper.',
        generic: 'That name did not work. Please try another.',
      },
      filterAll: 'Everyone',
      joinedLabel: 'Joined',
      joinCircleLabel: 'Join this circle',
      composerPlaceholder: 'Write something for the gathering…',
      composerA11y: 'Write a post for the gathering',
      composerHint:
        'Fresh words, written here — never copied from your entries. Posts are visible today and disappear at the midnight reset.',
      postButton: 'Post',
      postA11y: 'Post to the gathering',
      tooShortTitle: 'A little more, please',
      tooShortMessage: 'A post needs at least 10 characters — one honest line is enough.',
      tooLongTitle: 'A little shorter, please',
      tooLongMessage: 'Posts are at most 500 characters. Keep the line that matters most.',
      rateLimitedTitle: 'Slow down a moment',
      rateLimitedMessage: 'Too many posts in a short time. Give it a minute, then try again.',
      postFailedTitle: 'Couldn’t post',
      postFailedMessage: 'Your post couldn’t be sent. Nothing was posted. Please try again.',
      crisisTitle: 'You deserve real care, not opinions',
      crisisMessage:
        'What you wrote sounds like you might be in crisis. Peers in the gathering are not the right people for this — please reach out to someone trained to help, right now.',
      crisisFeedNote:
        'A post here was hidden because it may signal a crisis. It is not answered by peers — these are the people trained to help:',
      feedError: 'The gathering couldn’t be reached. Check your connection and try again.',
      retryButton: 'Try again',
      feedEmpty: 'Nothing here yet today. The gathering resets at midnight — be the first to say something kind.',
      anonymousAuthor: 'Someone in the gathering',
      helpedLabel: 'This helped',
      helpedA11y: 'This helped me',
      postOptionsTitle: 'About this post',
      postOptionsA11y: 'Options for this post',
      reportButton: 'Report — hide it for me',
    },
    // Share card (v1, 22 Dec 2026). The preview IS the card: what the
    // user sees is exactly what leaves the phone, as an image, through
    // the share sheet they pick. Nothing is public until they say so.
    share: {
      title: 'Share',
      intro:
        'This is exactly what will be public — nothing more. Your entry’s words are off unless you turn them on, and your name is off unless you turn it on.',
      cardEyebrow: 'Lighthouse',
      cardFooter: 'Shared from Lighthouse',
      includeWordsLabel: 'Include my words',
      includeWordsA11y: 'Include my entry’s words on the card',
      includeNameLabel: 'Include my name',
      includeNameA11y: 'Include my community name on the card',
      includeNote:
        'Already-posted images on other platforms are your own posts — taking this card down here does not take them down there.',
      shareButton: 'Share',
      shareA11y: 'Share this card',
      dialogTitle: 'Share your card',
      unavailableTitle: 'Sharing isn’t available',
      unavailableMessage: 'This device can’t open a share sheet, so there’s nowhere to send the card.',
      errorTitle: 'Couldn’t share',
      errorMessage: 'The card couldn’t be made right now. Nothing was sent anywhere. Please try again.',
    },
    stack: {
      privacyTitle: 'Privacy Policy',
      termsTitle: 'Terms of Service',
      lettersTitle: 'Letters to Tomorrow',
    },
    notFound: {
      title: 'Oops!',
      body: "This screen doesn't exist.",
      homeLink: 'Go to home screen!',
    },
  },
  // Lite Explore Lighthouses — a curated entry point into the same
  // Strength/Entry mechanic that already exists elsewhere in the app.
  // Not a new data model, not a new object type — just a themed doorway
  // into it. See docs/13-explore-lighthouses-vision.md for the fuller
  // vision this was deliberately scoped down from.
  //
  // German library (S7): each entry's `*De` fields are written in
  // German, not translated — same job, German words. The `name`
  // stays English everywhere: it is the stable strength key in the
  // database, and localising it would split a user's evidence across
  // two strength rows on a language switch. Screens display
  // `displayName` (resolved in src/lib/locale.ts). Believability
  // check per German line: docs/20-german-localisation-s7.md.
  lighthouses: [
    {
      name: 'Hope',
      reminder: "You've found your way through dark days before.",
      reflection: "What's kept you moving forward, even a little?",
      smaller: 'You got through yesterday.',
      nameDe: 'Hoffnung',
      reminderDe: 'Durch schwere Tage bist du schon einmal gekommen.',
      reflectionDe: 'Was hat dich weitergehen lassen, auch nur ein kleines Stück?',
      smallerDe: 'Gestern hast du es geschafft.',
    },
    {
      name: 'Rest',
      reminder: "You don't have to earn stillness.",
      reflection: 'What would it feel like to stop, just for a moment?',
      smaller: 'Even one quiet breath counts.',
      nameDe: 'Ruhe',
      reminderDe: 'Stille musst du dir nicht verdienen.',
      reflectionDe: 'Wie würde es sich anfühlen, einen Moment lang einfach anzuhalten?',
      smallerDe: 'Ein ruhiger Atemzug genügt.',
    },
    {
      name: 'Beginning Again',
      reminder: 'Today can be a beginning, even a small one.',
      reflection: 'When have you started over before?',
      smaller: 'A beginning can be one small step.',
      nameDe: 'Neuanfang',
      reminderDe: 'Heute kann ein Anfang sein, auch ein kleiner.',
      reflectionDe: 'Wann hast du schon einmal von vorn angefangen?',
      smallerDe: 'Ein Anfang kann ein kleiner Schritt sein.',
    },
    {
      name: 'Self Worth',
      reminder: "Your worth isn't something you earn.",
      reflection: "What's something about you that doesn't depend on what you do?",
      smaller: "You don't have to prove anything right now.",
      nameDe: 'Selbstwert',
      reminderDe: 'Dein Wert ist nichts, was du dir verdienen musst.',
      reflectionDe: 'Was an dir hängt nicht davon ab, was du leistest?',
      smallerDe: 'Jetzt gerade musst du nichts beweisen.',
    },
    {
      name: 'Quiet Courage',
      reminder: "Courage isn't always loud.",
      reflection: 'When did you quietly keep going, even when no one noticed?',
      smaller: 'Quietly keeping going counts too.',
      nameDe: 'Leiser Mut',
      reminderDe: 'Mut ist nicht immer laut.',
      reflectionDe: 'Wann bist du leise weitergemacht, auch wenn es niemand gesehen hat?',
      smallerDe: 'Leise weiterzumachen zählt auch.',
    },
    {
      name: 'Peace',
      reminder: 'Not everything needs solving right now.',
      reflection: 'What would it feel like to set this down for a moment?',
      smaller: "This one moment doesn't need an answer.",
      nameDe: 'Frieden',
      reminderDe: 'Nicht alles muss jetzt gelöst werden.',
      reflectionDe: 'Wie würde es sich anfühlen, das für einen Moment abzulegen?',
      smallerDe: 'Dieser eine Moment braucht keine Antwort.',
    },
    {
      name: 'Love',
      reminder: 'Start with love, even a little.',
      reflection: 'Who or what have you loved well, even imperfectly?',
      smaller: 'One kind thought is a start.',
      nameDe: 'Liebe',
      reminderDe: 'Fang mit Liebe an, auch mit ein bisschen.',
      reflectionDe: 'Wen oder was hast du gut geliebt, auch unvollkommen?',
      smallerDe: 'Ein freundlicher Gedanke ist ein Anfang.',
    },
    {
      name: 'Growth',
      reminder: "Little by little, you've grown.",
      reflection: "What's different about you now than a year ago?",
      smaller: 'One small change is still growth.',
      nameDe: 'Wachstum',
      reminderDe: 'Schritt für Schritt bist du gewachsen.',
      reflectionDe: 'Was ist heute anders an dir als vor einem Jahr?',
      smallerDe: 'Eine kleine Veränderung ist schon Wachstum.',
    },
    {
      name: 'Let Go',
      reminder: 'You can set something down, even for a moment.',
      reflection: 'Is there something you\'ve been carrying that you could set down?',
      smaller: 'You can pause carrying it, just for now.',
      nameDe: 'Loslassen',
      reminderDe: 'Du darfst etwas ablegen, auch nur für einen Moment.',
      reflectionDe: 'Gibt es etwas, das du trägst und das du ablegen könntest?',
      smallerDe: 'Du kannst es für jetzt einfach ruhen lassen.',
    },
    {
      name: 'Gratitude',
      reminder: 'Notice one small good thing, already here.',
      reflection: "What's something ordinary today that you're glad happened?",
      smaller: 'Something ordinary today went alright.',
      nameDe: 'Dankbarkeit',
      reminderDe: 'Bemerk eine kleine gute Sache, die schon da ist.',
      reflectionDe: 'Was ist heute an etwas ganz Gewöhnlichem gut gelaufen?',
      smallerDe: 'Etwas Gewöhnliches ist heute gut gelaufen.',
    },
  ],
};

// German UI copy (S7) — the same shape as CONTENT, written in
// German. All German here is written in German (du-form, plain,
// Charter tone), not machine-translated and not a word-for-word
// mirror where German would say it differently. Anything a native
// speaker should double-check is flagged in the review list in
// docs/20-german-localisation-s7.md — read it before shipping.
// `resolveContent` merges this over CONTENT, so a field left out
// here falls back to its English line. The lighthouse array is NOT
// mirrored here: its German fields live on the entries above.
export const CONTENT_DE: Omit<DeepPartial<typeof CONTENT>, 'lighthouses'> = {
  today: {
    reflectionPrompt:
      'Gab es in letzter Zeit einen Moment, der dich daran erinnert, dass das vielleicht schon stimmt?',
    tooBigLabel: 'Heute zu groß, um es zu glauben?',
    backToFirstLabel: 'Zurück zur ersten Zeile',
  },
  widget: {
    rememberLabel: 'ERINNERN',
    evidenceLabel: 'BEWEIS',
    evidenceLine: (lighthouseName: string, count: number) =>
      `${lighthouseName} — ${count} Mal erkannt`,
  },
  rememberPlus: {
    title: 'Erinnern+',
    patternLine: (strengthName: string, count: number) =>
      `${strengthName} ist diesen Monat leise ${count} Mal aufgetaucht.`,
    resurfaceLead: (when: string) => `${when.charAt(0).toUpperCase()}${when.slice(1)} hast du geschrieben:`,
  },
  onboarding: {
    prompt: 'Was ist eine Sache, die du getan hast, auch nur ein einziges Mal, auf die du leise stolz bist?',
  },
  strengths: {
    defaultStrengths: [
      { id: '1', name: 'Geduld', count: 3 },
      { id: '2', name: 'Mut', count: 5 },
    ],
    emptyStateText:
      'Ein leiser Ort für Momente, die dich daran erinnern, dass du geduldig warst. Wenn einer kommt, wird er sich hier gleich zu Hause fühlen.',
  },
  settings: {
    language: {
      title: 'Sprache',
      note: 'Die Sprache der App. Affirmationen und alle Texte wechseln mit.',
      german: 'Deutsch',
      english: 'English',
    },
    subscription: {
      label: 'Aktueller Tarif',
      tierFree: 'Kostenlos',
      tierPlus: 'Plus',
      tierFounding: 'Gründungsunterstützer',
      supportButton: 'Lighthouse unterstützen',
      supportNote:
        'Lighthouse Plus schaltet tiefere Werkzeuge zum Üben frei und unterstützt die Mission. Die Kernfunktionen bleiben immer kostenlos.',
      restoreButton: 'Käufe wiederherstellen',
      manageButton: 'Abo verwalten oder kündigen',
      cancelNote:
        'Du kannst jederzeit im Play Store kündigen — hier wird dir nie etwas berechnet, ohne dass du es selbst gewählt hast. Keine Testphase, keine überraschende Verlängerung.',
      notAvailableTitle: 'Noch nicht verfügbar',
      notAvailableMessage:
        'Lighthouse Plus kann noch nicht gekauft werden. Wenn es so weit ist: 1,99 $ im Monat oder 19 $ im Jahr — keine Testphase, und du kannst jederzeit im Play Store kündigen. Wir sagen dir Bescheid, sobald es da ist.',
      restoreFoundTitle: 'Willkommen zurück',
      restoreFoundMessage: 'Deine Käufe wurden wiederhergestellt. Dein Tarif ist jetzt ',
      restoreNothingTitle: 'Nichts wiederherzustellen',
      restoreNothingMessage:
        'Für dieses Konto wurden keine Käufe gefunden. Wenn du Lighthouse Plus mit einem anderen Konto gekauft hast, melde dich mit dem an und versuch es noch einmal.',
      manageUnavailableMessage:
        'Die Abo-Seite des Play Stores konnte nicht geöffnet werden. Du kannst auch in der Play-Store-App unter „Zahlungen & Abos“ kündigen.',
    },
    reminders: {
      title: 'Reflexions-Erinnerungen',
      description:
        'Erinnere mich einmal am Tag ans Nachdenken, zu einer zufälligen Zeit in den Stunden, die ich wähle. Sonst nichts.',
      fromLabel: 'Von',
      toLabel: 'Bis',
      enabledNote:
        'Höchstens eine sanfte Erinnerung am Tag. Es wird nichts irgendwohin gesendet — die Erinnerungen werden nur auf diesem Telefon geplant.',
      permissionDeniedTitle: 'Benachrichtigungen sind aus',
      permissionDeniedMessage:
        'Um einmal am Tag eine Reflexions-Erinnerung zu bekommen, schalte Benachrichtigungen für Lighthouse in den Einstellungen deines Telefons ein. Sonst wird nie etwas gesendet.',
    },
    appLock: {
      title: 'App-Sperre',
      description:
        'Fragt nach der PIN, dem Muster oder dem Fingerabdruck deines Telefons, bevor sich Lighthouse öffnet. Sie nutzt die Sperre deines Telefons — Lighthouse legt keine eigene PIN fest und speichert auch keine, also gibt es nichts Zusätzliches zu vergessen.',
      honestyNote:
        'Das sperrt die Tür, nicht die Worte: Es verschlüsselt deine Einträge nicht, und es ändert nichts daran, was auf dem Server gespeichert ist.',
      promptMessage: 'Lighthouse entsperren',
      cancelLabel: 'Abbrechen',
      fallbackLabel: 'Telefon-PIN verwenden',
      lockTitle: 'Lighthouse ist gesperrt',
      lockMessage: 'Nutze die PIN, das Muster oder den Fingerabdruck deines Telefons, um die App zu öffnen.',
      unlockButton: 'Entsperren',
      noLockTitle: 'Keine Telefonsperre eingerichtet',
      noLockMessage:
        'Dieses Telefon hat keine PIN, kein Muster und keinen Fingerabdruck eingerichtet, also gibt es nichts, wonach die App-Sperre fragen könnte. Richte eine Sperre in den Einstellungen deines Telefons ein — oder schalte die App-Sperre aus.',
      openSettingsButton: 'Telefoneinstellungen öffnen',
      turnOffButton: 'App-Sperre ausschalten',
      notNowButton: 'Nicht jetzt',
      checkFailedTitle: 'Telefonsperre konnte nicht geprüft werden',
      checkFailedMessage:
        'Lighthouse konnte nicht feststellen, ob dieses Telefon eine Sperre hat. Die App-Sperre bleibt aus — bitte versuch es später noch einmal.',
    },
    export: {
      title: 'Deine Einträge',
      description:
        'Deine Worte gehören dir. Exportiere alles, was du geschrieben hast — als Klartext, Markdown oder PDF — und schick es, wohin du willst. Die Datei wird auf diesem Telefon erstellt und verlässt es nur über das Teilen-Menü, das du wählst. Es wird nichts irgendwo hochgeladen.',
      textButton: 'Als Klartext exportieren',
      markdownButton: 'Als Markdown exportieren',
      pdfButton: 'Als PDF exportieren',
      emptyNote:
        'Noch nichts zu exportieren — du hast noch keine Einträge geschrieben. Wenn du welche schreibst, sind sie hier und du kannst sie mitnehmen.',
      emptyTitle: 'Noch nichts zu exportieren',
      emptyMessage:
        'Du hast noch keine Einträge geschrieben. Wenn du welche schreibst, sind sie hier und du kannst sie mitnehmen.',
      unavailableTitle: 'Teilen ist nicht verfügbar',
      unavailableMessage:
        'Dieses Gerät kann kein Teilen-Menü öffnen, also gibt es keinen Ort, an den die Datei geschickt werden könnte.',
      errorTitle: 'Export fehlgeschlagen',
      errorMessage:
        'Deine Einträge konnten gerade nicht exportiert werden. Es wurde nichts irgendwohin gesendet. Bitte versuch es später noch einmal.',
      fileTitle: 'Meine Lighthouse-Einträge',
      exportedLine: (count: number, date: string) =>
        `Exportiert ${date} · ${count} ${count === 1 ? 'Eintrag' : 'Einträge'}`,
    },
    // Community (Kamkunji, v1, 22 Dec 2026). German wording written
    // in German, not translated line by line — still awaiting the
    // native-speaker read-through that is open for S7 before launch.
    community: {
      title: 'Community',
      description:
        'Kamkunji ist die Runde — Menschen, die gemeinsam üben, offen und sichtbar. Dein Name in der Community ist ein Pseudonym, nie dein echter Name, und er ist nie mit deinen privaten Einträgen verbunden.',
      pseudonymLabel: 'Dein Name in der Runde',
      pseudonymHint: 'Ein Pseudonym, nicht dein echter Name. 2–24 Zeichen.',
      pseudonymPlaceholder: 'z. B. Stille Eiche',
      saveButton: 'Speichern',
      savedMessage: 'Gespeichert. Dein Name in der Community ist ',
      countryTitle: 'Länderkreis',
      countryHint:
        'Freiwillig, und von dir gewählt — nie aus deinem Standort. Wer einem Länderkreis beitritt, übt mit Menschen im selben Land und in derselben Sprache.',
      countryNone: 'Kein Land — nur weltweit',
      countryGermany: 'Deutschland',
      countryKenya: 'Kenia',
      profileTitle: 'Öffentliches Profil',
      profileHint:
        'Für alle, die öffentlich sein möchten: eine Seite für Kreative, die nur zeigt, was du teilen willst. Standardmäßig aus, und wer es widerruft, nimmt die Seite wieder offline.',
      profileComingNote:
        'Die öffentliche Seite selbst entsteht noch — dein Profil wird hier gespeichert, damit es bereit ist, wenn die Seite kommt. Karten teilen funktioniert schon heute, mit oder ohne Profil.',
      handleLabel: 'Kürzel',
      handleHint: 'Kleinbuchstaben, Zahlen und Bindestriche, 3–24 Zeichen.',
      displayNameLabel: 'Anzeigename',
      bioLabel: 'Über mich',
      linksLabel: 'Links zu deinen Profilen (einer pro Zeile)',
      enableProfileLabel: 'Mein Profil öffentlich machen',
      revokeButton: 'Öffentliches Profil widerrufen',
      revokedMessage: 'Dein öffentliches Profil ist aus. Nichts über dich ist öffentlich.',
      leaveTitle: 'Community verlassen',
      leaveButton: 'Kamkunji verlassen',
      leaveMessage:
        'Damit werden dein Pseudonym, deine Länderwahl und deine Kreise von diesem Telefon gelöscht, und dein öffentliches Profil wird widerrufen. Beiträge, die du schon geschickt hast, sind anonyme Tagesbeiträge — sie tragen keinen Namen und verschwinden beim Mitternachts-Reset.',
      leaveConfirm: 'Verlassen',
      leftMessage: 'Du hast die Runde verlassen. Du kannst jederzeit wieder beitreten.',
    },
  },
  letters: {
    title: 'Briefe an morgen',
    intro: 'Schreib einen Brief an dich selbst. Er bleibt auf diesem Telefon und kommt an dem Tag zurück, den du wählst.',
    privacyNote: 'Bleibt auf diesem Telefon. Es wird nichts irgendwohin gesendet.',
    writeButton: 'Einen Brief schreiben',
    openButton: 'Deine Briefe',
    noLetters: 'Noch nichts unterwegs. Wenn du einen schreibst, wird er hier sein.',
    countLine: (waiting: number, arrived: number) => {
      const parts: string[] = [];
      if (waiting > 0) parts.push(`${waiting} ${waiting === 1 ? 'Brief' : 'Briefe'} unterwegs`);
      if (arrived > 0) parts.push(`${arrived} ${arrived === 1 ? 'ist' : 'sind'} angekommen`);
      return parts.join(' · ');
    },
    listWaitingHeading: 'Noch unterwegs',
    listArrivedHeading: 'Angekommen',
    emptyList: 'Noch keine Briefe. Der erste beginnt mit einer einzigen Zeile an dich selbst.',
    arrivesOn: (date: string) => `Kommt am ${date} an`,
    arrivedOn: (date: string) => `Angekommen am ${date}`,
    writtenOn: (date: string) => `Geschrieben am ${date}`,
    waitingNote: (date: string) => `Noch unterwegs — er kommt am ${date} an.`,
    composeTitle: 'Einen Brief schreiben',
    composePlaceholder: 'Liebes Ich …',
    returnLabel: 'Wann soll er zurückkommen?',
    choiceTomorrow: 'Morgen',
    choiceOneMonth: 'In einem Monat',
    choiceOneYear: 'In einem Jahr',
    choiceBirthday: 'An einem Geburtstag',
    choiceDate: 'An einem Datum',
    monthLabel: 'Monat',
    dayLabel: 'Tag',
    yearLabel: 'Jahr',
    saveButton: 'Auf den Weg schicken',
    emptyTextError: 'Schreib erst etwas — auch nur eine Zeile.',
    datePastError: 'Wähl einen Tag nach heute.',
    savedTitle: 'Unterwegs.',
    savedWithPrompt: (date: string) => `Er kommt am ${date} zurück.`,
    savedWithoutPrompt: (date: string) =>
      `Er wird am ${date} hier auf dich warten. Benachrichtigungen sind aus, also wird er dich nicht antippen — komm zurück und finde ihn hier.`,
    backToLetters: 'Zurück zu deinen Briefen',
    keepButton: 'Behalten',
    letGoButton: 'Loslassen',
    letGoTitle: 'Diesen Brief loslassen?',
    letGoMessage: 'Damit wird der Brief gelöscht. Es gibt keine Kopie irgendwo anders — wenn er weg ist, ist er weg.',
    notificationBody: 'Ein Brief von dir wartet in Lighthouse.',
  },
  ui: {
    common: {
      cancel: 'Abbrechen',
      save: 'Speichern',
      close: 'Schließen',
      back: 'Zurück',
      errorTitle: 'Fehler',
      loading: 'Lädt …',
      saveFailed: 'Das hat sich nicht speichern lassen — magst du es gleich noch einmal versuchen?',
      storeError: 'Der Store war nicht erreichbar. Bitte versuch es später noch einmal.',
      purchasesError: 'Deine Käufe konnten nicht geprüft werden. Bitte versuch es später noch einmal.',
      deleteError: 'Das Konto konnte nicht gelöscht werden. Bitte versuch es später noch einmal.',
      settingError: 'Diese Einstellung konnte nicht geändert werden. Bitte versuch es später noch einmal.',
    },
    welcome: {
      // German headline (draft wording — needs the native-speaker
      // read-through that is still open for S7 before launch).
      headlineLine1: 'Eine Affirmations-App',
      headlineLine2: 'ein Begleiter für dein Wohlbefinden',
      supporting:
        'Jeden Morgen eine sanfte Zeile — und der Beweis aus deinem eigenen Leben, dass sie vielleicht schon stimmt.',
      continueA11y: 'Weiter zu Lighthouse',
      continueHint: 'Tippe irgendwo, um weiterzugehen',
    },
    onboarding: {
      introTitle: 'Willkommen bei Lighthouse',
      introBody:
        'Lighthouse ist eine Affirmations-App und ein stiller Begleiter für dein Wohlbefinden — jeden Morgen eine sanfte Zeile, und eine kleine tägliche Gewohnheit: den Beweis in deinem eigenen Leben zu bemerken, dass sie vielleicht stimmt.',
      step1:
        '1️⃣  Beginnen: Jeder Morgen startet mit einer sanften Affirmation — klein und konkret, so geschrieben, dass man sie glauben kann.',
      step2:
        '2️⃣  Nachdenken: Halte einen kleinen Beweis aus dem heutigen Tag fest — etwas, das du getan, überstanden oder bemerkt hast.',
      step3:
        '3️⃣  Erinnern: Lighthouse bewahrt ihn auf und zeigt ihn dir später wieder — Momente aus deinem eigenen Leben, die dich daran erinnern, wer du schon bist.',
      introClose: 'Keine richtigen Antworten. Nur du — aufmerksam für dich selbst.',
      tryItButton: 'Probieren wir es aus',
      entryPlaceholder: 'Schreib es hier …',
      entryA11y: 'Eine Sache, auf die du leise stolz bist',
      continueButton: 'Weiter',
      continueA11y: 'Weiter zur Benennung deiner Stärke',
      strengthTitle: 'Was sagt das über dich aus?',
      strengthSub: 'Wähl eine aus — oder benenn deine eigene.',
      starterSuggestions: ['Mut', 'Geduld', 'Dranbleiben'],
      ownPlaceholder: 'Oder benenn deine eigene …',
      ownA11y: 'Benenn deine eigene Stärke',
      finishA11y: 'Fertigstellen und Lighthouse öffnen',
    },
    today: {
      eyebrow: 'HEUTE',
      reminderCardLabel: 'Heutige Erinnerung',
      reflectButton: 'Nachdenken',
      reflectA11y: 'Über die heutige Erinnerung nachdenken',
      reflectTitle: 'Nachdenken',
      reflectPlaceholder: 'Teil einen Moment …',
      reflectionA11y: 'Deine Reflexion',
      cancelA11y: 'Abbrechen, diese Reflexion verwerfen',
      saveReflectionButton: 'Reflexion speichern',
      saveReflectionA11y: 'Reflexion speichern',
      rememberTitle: 'Erinnern',
      evidenceTitle: 'Beweis',
      evidenceCountLine: (count: number) => `${count} Mal erkannt`,
      footerLine: (count: number) =>
        `Du bist ${count} Mal leise hierher zurückgekehrt.\nJedes einzelne Mal hat gezählt.`,
    },
    strengths: {
      title: 'Deine Stärken',
      addButton: '+ Neuer Eintrag',
      addA11y: 'Neuen Eintrag hinzufügen',
      exploreCard: '✦ Leuchttürme entdecken',
      exploreA11y: 'Leuchttürme entdecken',
      backButton: '← Zurück zu den Stärken',
      backA11y: 'Zurück zu den Stärken',
      noEntries: 'Noch keine Einträge',
      entriesCount: (count: number) => `${count} ${count === 1 ? 'Eintrag' : 'Einträge'}`,
      entryA11y: (name: string, count: number) =>
        `${name}, ${count} ${count === 1 ? 'Eintrag' : 'Einträge'}`,
      modalTitle: 'Einen Moment festhalten',
      fieldLabel: 'Zu welcher Stärke gehört das?',
      strengthPlaceholder: 'z. B. Geduld, Mut …',
      strengthA11y: 'Zu welcher Stärke gehört das',
      entryPlaceholder: 'Was ist passiert?',
      entryFieldA11y: 'Was ist passiert',
      cancelA11y: 'Abbrechen, diesen Eintrag verwerfen',
      saveA11y: 'Eintrag speichern',
      shareButton: 'Teilen',
      shareStrengthA11y: (name: string) => `${name} teilen`,
      shareEntryA11y: 'Diesen Moment teilen',
      shareEntrySubline: (name: string) => `Ein Moment von ${name}`,
    },
    explore: {
      title: 'Leuchttürme entdecken',
      closeA11y: 'Leuchttürme entdecken schließen',
      subtitle: 'Orte zum Verweilen, keine Liste zum Abarbeiten.',
      backButton: '← Alle Leuchttürme',
      backA11y: 'Zurück zu allen Leuchttürmen',
      rememberTitle: 'Erinnern',
      evidenceTitle: 'Beweis',
      evidenceLine: (name: string, count: number) =>
        `Du hast ${name} ${count} Mal erkannt.`,
      reflectionTitle: 'Reflexion',
      savedText: 'Gespeichert. Danke, dass du es bemerkt hast.',
      reflectionPlaceholder: 'Schreib es hier, wenn du magst …',
      reflectionA11y: 'Deine Reflexion',
      saveButton: 'Speichern',
      saveA11y: 'Reflexion speichern',
    },
    settings: {
      notificationsTitle: 'Benachrichtigungen',
      privacyTitle: 'Datenschutz',
      subscriptionTitle: 'Abo',
      dangerTitle: 'Gefahrenzone',
      deleteButton: 'Konto & Daten löschen',
      deleteA11y: 'Konto und alle Daten löschen',
      deleteHint: 'Löscht dein Konto, deine Einträge und deine Stärken endgültig. Das lässt sich nicht rückgängig machen.',
      deleteTitle: 'Konto löschen',
      deleteMessage:
        'Bist du dir ganz sicher? Damit werden alle deine Einträge und Stärken endgültig gelöscht. Das lässt sich nicht rückgängig machen.',
      deleteConfirm: 'Alles löschen',
      comingSoonNote:
        'Lighthouse+ ist unterwegs — tiefere Werkzeuge zum Nachdenken, genauso leise gebaut wie alles hier. Keine Eile; wir sagen dir Bescheid.',
      privacyLink: 'Datenschutzerklärung',
      termsLink: 'Nutzungsbedingungen',
      remindersA11y: 'Reflexions-Erinnerungen',
      remindersHint: 'Einmal am Tag eine leise Erinnerung, zu einer zufälligen Zeit in den Stunden, die du wählst',
      appLockA11y: 'App-Sperre',
      appLockHint: 'Fragt nach der PIN, dem Muster oder dem Fingerabdruck deines Telefons, bevor sich Lighthouse öffnet',
      earlierStartA11y: 'Frühere Startstunde',
      laterStartA11y: 'Spätere Startstunde',
      earlierEndA11y: 'Frühere Endstunde',
      laterEndA11y: 'Spätere Endstunde',
      exportTextA11y: 'Einträge als Klartext exportieren',
      exportTextHint: 'Öffnet das Teilen-Menü mit allen deinen Einträgen als Textdatei',
      exportMdA11y: 'Einträge als Markdown exportieren',
      exportMdHint: 'Öffnet das Teilen-Menü mit allen deinen Einträgen als Markdown-Datei',
      exportPdfA11y: 'Einträge als PDF exportieren',
      exportPdfHint: 'Öffnet das Teilen-Menü mit allen deinen Einträgen als PDF-Datei',
      supportA11y: 'Lighthouse unterstützen',
      restoreA11y: 'Käufe wiederherstellen',
      manageA11y: 'Abo im Play Store verwalten oder kündigen',
      currentPlanLoading: 'Aktueller Tarif: lädt',
      currentPlan: (tier: string) => `Aktueller Tarif: ${tier}`,
    },
    letters: {
      closeA11y: 'Briefe schließen',
      backA11y: 'Zurück zu deinen Briefen',
      arrivedA11y: (date: string) => `Brief angekommen ${date}`,
      arrivingA11y: (date: string) => `Brief kommt an ${date}`,
      birthdayMonthA11y: 'Geburtsmonat',
      birthdayDayA11y: 'Geburtstag',
      returnDayA11y: 'Rückkehrtag',
      returnMonthA11y: 'Rückkehrmonat',
      returnYearA11y: 'Rückkehrjahr',
      letterA11y: 'Dein Brief',
    },
    tabs: {
      today: 'Heute',
      strengths: 'Stärken',
      kamkunji: 'Kamkunji',
      settings: 'Einstellungen',
    },
    kamkunji: {
      title: 'Kamkunji',
      subtitle: 'die Runde',
      promise:
        'Eine Runde der Empathie — gesehen und gehört werden. Drei Versprechen: kein Rat als Diagnose, keine Krisenberatung durch andere Teilnehmende — wer in einer Krise ist, wird zu echter Hilfe geführt, nicht zu Meinungen — und Freundlichkeit zuerst. Deine Beiträge sind anonym: sie tragen dein Pseudonym, nie deinen echten Namen, und nie ein Wort aus deinen privaten Einträgen.',
      pseudonymPlaceholder: 'Wähl ein Pseudonym …',
      pseudonymA11y: 'Dein Pseudonym in der Runde',
      suggestButton: 'Schlag mir eins vor',
      suggestA11y: 'Ein Pseudonym vorschlagen',
      joinButton: 'Der Runde beitreten',
      joinA11y: 'Kamkunji beitreten',
      joinNote:
        'Der Beitritt ist kostenlos und freiwillig. Dein Pseudonym lebt auf diesem Telefon und ist nie mit deinen privaten Einträgen verbunden. Du kannst jederzeit wieder gehen.',
      joinError: {
        'too-short': 'Mindestens zwei Zeichen — auch ein kurzer Name braucht etwas, woran man sich festhalten kann.',
        'too-long': 'Höchstens vierundzwanzig Zeichen, bitte.',
        characters: 'Nur Buchstaben, Zahlen, Leerzeichen und Bindestriche.',
        'looks-personal': 'Das sieht nach einer E-Mail oder einer Nummer aus — wähl einen Namen, der auf dem Papier nicht du bist.',
        generic: 'Dieser Name hat nicht funktioniert. Bitte versuch einen anderen.',
      },
      filterAll: 'Alle',
      joinedLabel: 'Beigetreten',
      joinCircleLabel: 'Diesem Kreis beitreten',
      composerPlaceholder: 'Schreib etwas für die Runde …',
      composerA11y: 'Einen Beitrag für die Runde schreiben',
      composerHint:
        'Frische Worte, hier geschrieben — nie aus deinen Einträgen kopiert. Beiträge sind heute sichtbar und verschwinden beim Mitternachts-Reset.',
      postButton: 'Posten',
      postA11y: 'In der Runde posten',
      tooShortTitle: 'Ein bisschen mehr, bitte',
      tooShortMessage: 'Ein Beitrag braucht mindestens 10 Zeichen — eine ehrliche Zeile genügt.',
      tooLongTitle: 'Ein bisschen kürzer, bitte',
      tooLongMessage: 'Beiträge sind höchstens 500 Zeichen lang. Behalte die Zeile, die am wichtigsten ist.',
      rateLimitedTitle: 'Einen Moment langsam',
      rateLimitedMessage: 'Zu viele Beiträge in kurzer Zeit. Gib dem Ganzen eine Minute und versuch es dann noch einmal.',
      postFailedTitle: 'Konnte nicht posten',
      postFailedMessage: 'Dein Beitrag konnte nicht gesendet werden. Es wurde nichts gepostet. Bitte versuch es noch einmal.',
      crisisTitle: 'Du verdienst echte Hilfe, keine Meinungen',
      crisisMessage:
        'Was du geschrieben hast, klingt, als könntest du in einer Krise sein. Die Menschen in der Runde sind dafür nicht die richtigen — bitte wende dich jetzt an jemanden, der dafür ausgebildet ist.',
      crisisFeedNote:
        'Ein Beitrag hier wurde verborgen, weil er auf eine Krise hindeuten könnte. Er wird nicht von anderen beantwortet — das sind die Menschen, die dafür ausgebildet sind:',
      feedError: 'Die Runde war nicht erreichbar. Prüf deine Verbindung und versuch es noch einmal.',
      retryButton: 'Noch einmal versuchen',
      feedEmpty: 'Heute noch nichts hier. Die Runde startet um Mitternacht neu — sag als Erste oder Erster etwas Freundliches.',
      anonymousAuthor: 'Jemand aus der Runde',
      helpedLabel: 'Das hat geholfen',
      helpedA11y: 'Das hat mir geholfen',
      postOptionsTitle: 'Über diesen Beitrag',
      postOptionsA11y: 'Optionen für diesen Beitrag',
      reportButton: 'Melden — für mich ausblenden',
    },
    share: {
      title: 'Teilen',
      intro:
        'Das ist genau das, was öffentlich wird — nicht mehr. Die Worte deines Eintrags sind aus, bis du sie einschaltest, und dein Name ist aus, bis du ihn einschaltest.',
      cardEyebrow: 'Lighthouse',
      cardFooter: 'Geteilt aus Lighthouse',
      includeWordsLabel: 'Meine Worte einfügen',
      includeWordsA11y: 'Die Worte meines Eintrags auf die Karte setzen',
      includeNameLabel: 'Meinen Namen einfügen',
      includeNameA11y: 'Meinen Community-Namen auf die Karte setzen',
      includeNote:
        'Bilder, die du auf anderen Plattformen schon gepostet hast, sind deine eigenen Beiträge — sie hier zu entfernen, entfernt sie dort nicht.',
      shareButton: 'Teilen',
      shareA11y: 'Diese Karte teilen',
      dialogTitle: 'Deine Karte teilen',
      unavailableTitle: 'Teilen ist nicht verfügbar',
      unavailableMessage: 'Dieses Gerät kann kein Teilen-Menü öffnen, also gibt es keinen Ort, an den die Karte geschickt werden könnte.',
      errorTitle: 'Konnte nicht teilen',
      errorMessage: 'Die Karte konnte gerade nicht erstellt werden. Es wurde nichts irgendwohin gesendet. Bitte versuch es noch einmal.',
    },
    stack: {
      privacyTitle: 'Datenschutzerklärung',
      termsTitle: 'Nutzungsbedingungen',
      lettersTitle: 'Briefe an morgen',
    },
    notFound: {
      title: 'Hoppla!',
      body: 'Diesen Bildschirm gibt es nicht.',
      homeLink: 'Zum Startbildschirm!',
    },
  },
};
