import type { GoalType, LanguageMode } from './nakshatraData';

export interface Translations {
  // Navigation & Tabs
  nav: {
    home: string;
    decode: string;
    journey: string;
    journeyShort: string;
    ideology: string;
    profile: string;
  };
  // Post-Login Language Selection Screen
  langScreen: {
    badge: string;
    title: string;
    subtitle: string;
    englishDesc: string;
    hindiDesc: string;
    hinglishDesc: string;
    continueNote: string;
  };
  // Empty State (No Birth Data Yet)
  emptyState: {
    badge: string;
    title: string;
    subtitle: string;
    ctaButton: string;
    liveMoonLabel: string;
  };
  // Goal Labels (keys remain GoalType)
  goals: Record<GoalType, string>;
  // Door Names
  doors: {
    'Dharma Door': string;
    'Artha Door': string;
    'Kama Door': string;
    'Moksha Door': string;
  };
  // AuthGate
  auth: {
    tagline: string;
    heroTitlePrefix: string;
    heroTitleAccent: string;
    heroDesc: string;
    secureAccess: string;
    chooseAccount: string;
    emailSignInTitle: string;
    createAccountTitle: string;
    resetPasswordTitle: string;
    continueGoogle: string;
    continueEmail: string;
    orTry: string;
    continueGuest: string;
    syncNote: string;
    yourName: string;
    namePlaceholder: string;
    emailAddress: string;
    password: string;
    forgotPassword: string;
    passwordPlaceholder: string;
    pleaseWait: string;
    sendResetLink: string;
    createAccountBtn: string;
    signInBtn: string;
    backToOptions: string;
    newUserPrompt: string;
    existingUserPrompt: string;
    resetSentInfo: string;
    errPopupClosed: string;
    errOpNotAllowed: string;
    errInvalidCred: string;
    errEmailInUse: string;
    errWeakPass: string;
    errInvalidEmail: string;
    errGeneric: string;
  };
  // Home Tab
  home: {
    welcomeBack: string;
    liveTelemetry: string;
    heroTitlePrefix: string;
    heroTitleAccent: string;
    heroLeadStart: string;
    heroLeadMiddle: string;
    heroLeadEnd: string;
    viewDecodeBtn: string;
    askSaathiBtn: string;
    goldEnergyLabel: string;
    janmaSectorLabel: string;
    padaLabel: string;
    aksharLabel: string;
    editBirthDetails: string;
    setBirthDetails: string;
    liveMoonTag: string;
    myJanmaTag: string;
    siderealUnit: string;
    liveMoonCardTitle: string;
    liveBadge: string;
    lordLabel: string;
    moonPhaseLabel: string;
    illuminationLabel: string;
    mySectorCardTitle: string;
    planetLabel: string;
    elementLabel: string;
    ganaLabel: string;
    todaysDecodeCardTitle: string;
    beadPrefix: string;
    playingStatus: string;
    preparingVoice: string;
    offlineClearVoice: string;
    retryVoice: string;
    femaleLabel: string;
    maleLabel: string;
    pauseLabel: string;
    resumeLabel: string;
    stopLabel: string;
    dailyTaraPrefix: string;
    tithiLabel: string;
    yogaLabel: string;
    karanaLabel: string;
    todaysTaraHeader: string;
    todaysActionHeader: string;
    focusSuffix: string;
    doThisTitle: string;
    avoidThisTitle: string;
    whatsappShare: string;
    emailShare: string;
    copyLink: string;
    copied: string;
    fullDecodeLink: string;
    compatShortcutBtn: string;
    pillarsEyebrow: string;
    pillarsHeading: string;
    p1Tag: string;
    p1Title: string;
    p1Desc: string;
    p2Tag: string;
    p2Title: string;
    p2Desc: string;
    p3Tag: string;
    p3Title: string;
    p3Desc: string;
    tapToExpand: string;
    tapToCollapse: string;
    calculatedByLahiri: string;
    sunriseLabel: string;
    sunsetLabel: string;
    lagnaLabel: string;
    jdLabel: string;
    tropicalMoonLabel: string;
    ayanamsaValueLabel: string;
    taraFormulaLabel: string;
    transitNoteLabel: string;
    goldEnergyScoreLabel: string;
    downloadKundliPdfBtn: string;
  };
  // Decode Tab
  decode: {
    eyebrow: string;
    titleSuffix: string;
    listenDecode: string;
    pauseDecode: string;
    generatingVoice: string;
    subPersonal: string;
    subChart: string;
    subMatch: string;
    subDirectory: string;
    janmaLabel: string;
    naamAksharTitle: string;
    degreeSpan: string;
    rulingPlanet: string;
    element: string;
    quality: string;
    gana: string;
    symbol: string;
    deity: string;
    layer1Title: string;
    layer1Desc: string;
    layer2Title: string;
    layer2Desc: string;
    layer3Title: string;
    layer3Desc: string;
    todaysLiveTara: string;
    lagnaKundliTitle: string;
    ayanamsaLabel: string;
    legendLagna: string;
    legendJanmaMoon: string;
    legendNatalSun: string;
    legendLiveMoon: string;
    coordsTitle: string;
    editBirthBtn: string;
    colLayer: string;
    colNakshatra: string;
    colPada: string;
    colRashi: string;
    colDeg: string;
    layerMoonRow: string;
    layerLagnaRow: string;
    layerSunRow: string;
    layerLiveRow: string;
    birthDateLabel: string;
    exactTimeLabel: string;
    birthCityLabel: string;
    coordinatesLabel: string;
    moonRashiLabel: string;
    lagnaRashiLabel: string;
    suryaRashiLabel: string;
    birthDetailsUsedTitle: string;
    compatEyebrow: string;
    compatTitle: string;
    listenMatch: string;
    pauseMatch: string;
    secondProfileTitle: string;
    secondProfileSub: string;
    resetBtn: string;
    alignContext: string;
    ctxRomantic: string;
    ctxCofounder: string;
    ctxFriendship: string;
    ctxProperty: string;
    partnerNameLabel: string;
    partnerNamePlaceholder: string;
    partnerCityLabel: string;
    partnerDobLabel: string;
    partnerTimeLabel: string;
    enterPartnerPrompt: string;
    synastryChordTitle: string;
    taraHarmony: string;
    commFlow: string;
    firmwareAlign: string;
    bidirMatrix: string;
    todaysSharedWindow: string;
    todayLabel: string;
    jointVerdict: string;
    jointGreen: string;
    jointCaution: string;
    jointMixed: string;
    sectorPrefix: string;
    fourPadaAkshar: string;
    liveTag: string;
    youTag: string;
    useMyCityBtn: string;
    saveMatchBtn: string;
    matchSavedBtn: string;
    savedProfilesTitle: string;
    shareMatchBtn: string;
    copyMatchBtn: string;
    copiedMatchBtn: string;
    stepCountLabel: string;
    wheelTapHint: string;
    inspectedSectorTara: string;
    formCompleteBadge: string;
    formProgressLabel: string;
  };
  // 108 Journey Tab
  journey: {
    eyebrow: string;
    title: string;
    listenBead: string;
    pauseBead: string;
    todayBeadFormula: string;
    microPracticeLabel: string;
    completeBtn: string;
    completedBtn: string;
    completedToast: string;
    completedCountLabel: string;
    activeStreakLabel: string;
    daysUnit: string;
    architectureTitle: string;
    architectureDesc: string;
    calendarTitle: string;
    goldDaysUnit: string;
    selectedDayDetail: string;
    statusCompleted: string;
    statusPending: string;
    statusMissed: string;
    allBeadsTitle: string;
    filterAll: string;
    filterPending: string;
    filterDone: string;
    todayTag: string;
  };
  // Profile Tab
  profile: {
    cloudSynced: string;
    guestMode: string;
    logout: string;
    fullName: string;
    namePlaceholder: string;
    primaryGoal: string;
    decodeLanguage: string;
    birthPlaceCity: string;
    dateOfBirth: string;
    exactBirthTime: string;
    dailyReminderTitle: string;
    dailyReminderSub: string;
    on: string;
    off: string;
    audioEngineTitle: string;
    audioEngineSub: string;
    studioReady: string;
    instantSpeech: string;
    webSpeechTitle: string;
    webSpeechDesc: string;
    geminiTtsTitle: string;
    geminiTtsDesc: string;
    inviteTitle: string;
    inviteDesc: string;
    whatsappInvite: string;
    emailInvite: string;
    launchWizard: string;
    deleteMyData: string;
    saveRecalculate: string;
    saved: string;
    cityWarningBeforeSave: string;
    reminderNotifPrompt: string;
    reminderSetPrefix: string;
    reminderBlocked: string;
    reminderPaused: string;
    starAnimationTitle: string;
    starAnimationSub: string;
    lowPowerModeTitle: string;
    lowPowerModeSub: string;
  };
  // Onboarding Wizard & Modals
  wizard: {
    calculatingLabel: string;
    readyLabel: string;
    stepPrefix: string;
    blueprintTitleSuffix: string;
    personalizeTitle: string;
    calculatingTitle: string;
    calculatingSub: string;
    openDashboard: string;
    yourNameLabel: string;
    yourNamePlaceholder: string;
    preferredLangLabel: string;
    dobTitle: string;
    dayLabel: string;
    monthLabel: string;
    yearLabel: string;
    timeTitle: string;
    timeWarning: string;
    cityLabel: string;
    selectGoalLabel: string;
    cancel: string;
    back: string;
    nextStep: string;
    buildDecode: string;
    enterRequiredWarning: string;
    deleteModalTitle: string;
    deleteModalDesc: string;
    deleting: string;
    yesDelete: string;
  };
  // Notifications & Footer
  misc: {
    alertsTitle: string;
    beadCompletedAlert: string;
    beadPendingAlert: string;
    dailyReminderLabel: string;
    settingsLink: string;
    dataSourcePrefix: string;
    updatedLabel: string;
    footerTagline: string;
    contactLabel: string;
    initializing: string;
    calculating: string;
    recoveryTitle: string;
    recoveryDesc: string;
    resumeApp: string;
  };
  // Billing, Plans, UPI Checkout, Paywall & PDF Reports
  billing: {
    plansEyebrow: string;
    plansHeading: string;
    plansSubtitle: string;
    bestValueBadge: string;
    currentPlanBadge: string;
    activePlanLabel: string;
    expiresOnLabel: string;
    noExpiryLabel: string;
    pdfReportsTitle: string;
    pdfReportsSub: string;
    reportKundliTitle: string;
    reportKundliDesc: string;
    report30Title: string;
    report30Desc: string;
    report365Title: string;
    report365Desc: string;
    reportYearlyTitle: string;
    reportYearlyDesc: string;
    downloadPdfBtn: string;
    downloadingPdfBtn: string;
    alreadyDownloadedBadge: string;
    upgradeToUnlockBtn: string;
    lockedBadge: string;
    unlockedBadge: string;
    paywallTitle: string;
    paywallSubtitle: string;
    paywallCta: string;
    checkoutTitle: string;
    checkoutSub: string;
    selectPayMethod: string;
    methodPayuUpi: string;
    methodPayuCard: string;
    methodPayuNb: string;
    payuGatewayBtn: string;
    payuTestBadge: string;
    payuVpaLabel: string;
    payuCardLabel: string;
    payuBankLabel: string;
    payuTestHint: string;
    confirmPaySuccessBtn: string;
    simulateFailBtn: string;
    paymentProcessing: string;
    paymentFailedMsg: string;
    paymentSuccessTitle: string;
    paymentSuccessDesc: string;
    downloadNowBtn: string;
    emailPdfLinkBtn: string;
    whatsappPdfLinkBtn: string;
    retryPayBtn: string;
    closeBtn: string;
    wordCountNote: string;
    oneTimeExhaustedMsg: string;
    signInRequiredForBilling: string;
    useTestCardTitle: string;
    useTestCardBtn: string;
    testCardCopiedMsg: string;
    copyLabel: string;
    copiedLabel: string;
    verifyReturnBtn: string;
    waitingPayuReturn: string;
    verifyFailedPrefix: string;
    hashVerifyNote: string;
    paymentRequiredMsg: string;
    namePopupTitle: string;
    namePopupDesc: string;
    nameInputLabel: string;
    nameInputPlaceholder: string;
    saveAndDownloadBtn: string;
    nameValidationErr: string;
  };
  // Ideology Page ("Explore Our Ideology")
  ideology: {
    pageTitle: string;
    featuredTopics: string;
    newThisWeekBadge: string;
    readBtn: string;
    readingBtn: string;
    weekLabelPrefix: string;
    refreshesMondayNote: string;
    publishedLabel: string;
    wordsLabel: string;
    comingSoonTitle: string;
    comingSoonDesc: string;
    checkCurrentWeekBtn: string;
    likeBtn: string;
    likedBtn: string;
    saveBtn: string;
    savedBtn: string;
    shareBtn: string;
    shareWhatsappBtn: string;
    copiedLinkToast: string;
    connectionMissingBirth: string;
    connectionCtaBtn: string;
    tabThisWeek: string;
    tabSaved: string;
    tabArchive: string;
    savedEmptyTitle: string;
    savedEmptyDesc: string;
    mondayAlertTitle: string;
    mondayAlertSub: string;
    enableAlertBtn: string;
    alertEnabledBadge: string;
    alertBlockedMsg: string;
    syncQueueBtn: string;
    syncingQueueBtn: string;
    queueSyncedMsg: string;
    topicMoonTitle: string;
    topicMoonDesc: string;
    topicFirmwareTitle: string;
    topicFirmwareDesc: string;
    topicScareTitle: string;
    topicScareDesc: string;
    closeReaderBtn: string;
  };
}

export const TRANSLATIONS: Record<LanguageMode, Translations> = {
  English: {
    nav: {
      home: 'Home',
      decode: 'Decode',
      journey: '108 Journey',
      journeyShort: '108',
      ideology: 'Ideology',
      profile: 'Profile',
    },
    langScreen: {
      badge: 'STEP 1 · SELECT INTERFACE & VOICE LANGUAGE',
      title: 'Choose Your Language',
      subtitle: 'Your entire NakshatraLive experience, daily Tara guidance, and voice narration will adapt immediately.',
      englishDesc: 'Pure English interface and voice narration',
      hindiDesc: 'Pure Devanagari Hindi interface and voice',
      hinglishDesc: 'Conversational Roman Hindi + English mix',
      continueNote: 'You can switch languages anytime inside Profile.',
    },
    emptyState: {
      badge: 'CALIBRATION REQUIRED',
      title: 'No Birth Firmware Yet',
      subtitle: 'No profile data is saved yet. Enter your Name, Date of Birth, Exact Birth Time, and Birth City to calculate your real 27-Nakshatra blueprint.',
      ctaButton: 'Create My Decode',
      liveMoonLabel: 'Live Transit Moon (IST)',
    },
    goals: {
      Paisa: 'Wealth',
      Career: 'Career',
      Love: 'Love',
      Health: 'Health',
      Study: 'Study',
    },
    doors: {
      'Dharma Door': 'Dharma Door',
      'Artha Door': 'Artha Door',
      'Kama Door': 'Kama Door',
      'Moksha Door': 'Moksha Door',
    },
    auth: {
      tagline: '27 NAKSHATRA SYSTEM · YOUR LIFE FIRMWARE',
      heroTitlePrefix: 'My Daily',
      heroTitleAccent: 'Decode',
      heroDesc: 'Live Moon transit, Tara Bala decision clarity, and your 108 Beads daily habit streak — securely synced to your account.',
      secureAccess: 'SECURE ACCESS',
      chooseAccount: 'Sign In to NakshatraLive',
      emailSignInTitle: 'Sign In with Email',
      createAccountTitle: 'Create Your Account',
      resetPasswordTitle: 'Reset Your Password',
      continueGoogle: 'Continue with Google',
      continueEmail: 'Continue with Email',
      orTry: 'OR INSTANT TRY',
      continueGuest: 'Continue as Guest (Local Save)',
      syncNote: 'Signing in with Google or Email saves your birth profile and 108 Beads progress safely to the cloud across devices.',
      yourName: 'Your Name',
      namePlaceholder: 'Enter your full name',
      emailAddress: 'Email Address',
      password: 'Password',
      forgotPassword: 'Forgot Password?',
      passwordPlaceholder: 'Minimum 6 characters',
      pleaseWait: 'Please wait...',
      sendResetLink: 'Send Reset Link',
      createAccountBtn: 'Create Account',
      signInBtn: 'Sign In',
      backToOptions: '← Back to All Options',
      newUserPrompt: 'New user? Create Account',
      existingUserPrompt: 'Already have an account? Sign In',
      resetSentInfo: 'Password reset link sent to your email. Please check your Inbox and Spam folder.',
      errPopupClosed: 'Google sign-in popup was closed. Please try signing in again.',
      errOpNotAllowed: 'Email/Password sign-in is not enabled in Firebase Console. Please continue with Google.',
      errInvalidCred: 'Email or password did not match. Please try again or reset your password.',
      errEmailInUse: 'This email is already registered. Please switch to Sign In.',
      errWeakPass: 'Password must be at least 6 characters long.',
      errInvalidEmail: 'Please enter a valid email address.',
      errGeneric: 'Could not complete sign-in. Please check your connection and try again.',
    },
    home: {
      welcomeBack: 'Welcome Back',
      liveTelemetry: 'LIVE LUNAR TELEMETRY (IST)',
      heroTitlePrefix: 'My Daily',
      heroTitleAccent: 'Decode',
      heroLeadStart: 'Today Moon is in',
      heroLeadMiddle: 'activating your',
      heroLeadEnd: '',
      viewDecodeBtn: 'View My Decode',
      askSaathiBtn: 'Bol Ke Poochho',
      goldEnergyLabel: "Today's Gold Energy",
      janmaSectorLabel: 'Birth Sector',
      padaLabel: 'Pada',
      aksharLabel: 'Name Syllable',
      editBirthDetails: 'Edit Birth Details',
      setBirthDetails: 'Set Birth Details →',
      liveMoonTag: 'Live Moon',
      myJanmaTag: 'My Birth Sector',
      siderealUnit: 'Sidereal',
      liveMoonCardTitle: 'Live Moon',
      liveBadge: 'LIVE',
      lordLabel: 'Lord',
      moonPhaseLabel: 'Moon Phase',
      illuminationLabel: 'Illumination',
      mySectorCardTitle: 'My Sector',
      planetLabel: 'Planet',
      elementLabel: 'Element',
      ganaLabel: 'Gana',
      todaysDecodeCardTitle: "Today's Decode",
      beadPrefix: 'Bead',
      playingStatus: 'Playing...',
      preparingVoice: 'Preparing clear voice...',
      offlineClearVoice: 'Offline Clear Voice',
      retryVoice: 'Dobara Suno',
      femaleLabel: 'Female',
      maleLabel: 'Male',
      pauseLabel: 'Pause',
      resumeLabel: 'Resume',
      stopLabel: 'Stop',
      dailyTaraPrefix: 'Daily Tara Bala Decode:',
      tithiLabel: 'Tithi',
      yogaLabel: 'Yoga',
      karanaLabel: 'Karana',
      todaysTaraHeader: "Today's Tara",
      todaysActionHeader: "Today's 1 Action",
      focusSuffix: 'Focus',
      doThisTitle: 'Do This Today',
      avoidThisTitle: 'Avoid Today',
      whatsappShare: 'Share on WhatsApp',
      emailShare: 'Send via Email',
      copyLink: 'Copy Link',
      copied: 'Copied!',
      fullDecodeLink: 'Full 3-Layer Decode & Kundli',
      compatShortcutBtn: 'Compatibility Match',
      pillarsEyebrow: 'NakshatraLive Firmware Core',
      pillarsHeading: 'Built on Precision, Voice & Daily Execution',
      p1Tag: '01 · 108-SECTOR GRANULARITY',
      p1Title: '27 Nakshatras × 4 Padas',
      p1Desc: 'Instead of broad 12-sign summaries, NakshatraLive computes your sidereal Moon degree, Pada, Name Syllable, and daily Tara Bala.',
      p2Tag: '02 · 112 DOORS HABIT LOOP',
      p2Title: '2-Minute Daily Beads',
      p2Desc: 'Turn cosmic timing into action through Dharma, Artha, Kama, and Moksha doors — one focused 2-minute bead per day.',
      p3Tag: '03 · VOICE-FIRST CLARITY',
      p3Title: 'English, Hindi & Hinglish Audio',
      p3Desc: 'Listen to your daily Tara briefing, bead practice, and compatibility decode hands-free in your selected language.',
      tapToExpand: 'Tap for deeper telemetry & transit notes',
      tapToCollapse: 'Collapse telemetry',
      calculatedByLahiri: 'Calculated by Lahiri Ayanamsa',
      sunriseLabel: 'Sunrise',
      sunsetLabel: 'Sunset',
      lagnaLabel: 'Lagna',
      jdLabel: 'Julian Day',
      tropicalMoonLabel: 'Tropical Moon',
      ayanamsaValueLabel: 'Lahiri Ayanamsa',
      taraFormulaLabel: 'Tara Distance',
      transitNoteLabel: 'Live Transit Note',
      goldEnergyScoreLabel: 'Gold Energy',
      downloadKundliPdfBtn: 'Download Full PDF',
    },
    decode: {
      eyebrow: 'Personal Firmware Blueprint',
      titleSuffix: '’s 27-Nakshatra Decode',
      listenDecode: 'Listen to My Decode',
      pauseDecode: 'Pause Decode Audio',
      generatingVoice: 'Generating Voice...',
      subPersonal: 'Personal Decode',
      subChart: 'Kundli Chart',
      subMatch: 'Compatibility Match',
      subDirectory: '27 Nakshatras',
      janmaLabel: 'Janma Nakshatra',
      naamAksharTitle: 'Name Syllable',
      degreeSpan: 'Degree Span',
      rulingPlanet: 'Ruling Planet',
      element: 'Element',
      quality: 'Quality',
      gana: 'Gana',
      symbol: 'Symbol',
      deity: 'Presiding Deity',
      layer1Title: 'Layer 1 · Moon Nakshatra (Mind)',
      layer1Desc: 'Your emotional operating system, subconscious instincts, and daily Tara Bala anchor.',
      layer2Title: 'Layer 2 · Lagna Nakshatra (Life Path)',
      layer2Desc: 'Ascendant — how the world perceives you and how your career trajectory unfolds.',
      layer3Title: 'Layer 3 · Sun Nakshatra (Soul)',
      layer3Desc: 'Solar core — your willpower, authority, and long-term purpose direction.',
      todaysLiveTara: "Today's Live Tara",
      lagnaKundliTitle: 'North Indian Lagna Kundli',
      ayanamsaLabel: 'Ayanamsa',
      legendLagna: 'Lagna',
      legendJanmaMoon: 'Birth Moon',
      legendNatalSun: 'Natal Sun',
      legendLiveMoon: 'Live Moon',
      coordsTitle: '3-Layer Firmware Coordinates',
      editBirthBtn: 'Edit Birth Data',
      colLayer: 'Layer',
      colNakshatra: 'Nakshatra',
      colPada: 'Pada',
      colRashi: 'Rashi',
      colDeg: 'Sidereal Deg',
      layerMoonRow: 'Moon (Mind)',
      layerLagnaRow: 'Lagna (Life Path)',
      layerSunRow: 'Sun (Soul)',
      layerLiveRow: 'Live Transit Moon',
      birthDateLabel: 'Birth Date',
      exactTimeLabel: 'Exact Time',
      birthCityLabel: 'Birth City',
      coordinatesLabel: 'Coordinates',
      moonRashiLabel: 'Moon Rashi',
      lagnaRashiLabel: 'Lagna',
      suryaRashiLabel: 'Surya Rashi',
      birthDetailsUsedTitle: 'Birth Details Used for Calculation',
      compatEyebrow: 'Bidirectional Tara Bala · 3-Layer Firmware Synastry',
      compatTitle: 'Nakshatra Compatibility Engine',
      listenMatch: 'Listen to Match Decode',
      pauseMatch: 'Pause Match Audio',
      secondProfileTitle: 'Second Birth Profile',
      secondProfileSub: 'Calculates Nakshatra, Pada & bidirectional Tara against your birth chart.',
      resetBtn: 'Clear',
      alignContext: 'Alignment Context',
      ctxRomantic: 'Romantic',
      ctxCofounder: 'Co-Founder',
      ctxFriendship: 'Friendship',
      ctxProperty: 'Property Yog',
      partnerNameLabel: 'Partner / Person Name',
      partnerNamePlaceholder: 'Enter partner name',
      partnerCityLabel: 'Birth City',
      partnerDobLabel: 'Birth Date (DD / MM / YYYY)',
      partnerTimeLabel: 'Exact Birth Time',
      enterPartnerPrompt: 'Enter partner name, date of birth, exact birth time, and select a birth city from the list to compute real Nakshatra compatibility.',
      synastryChordTitle: '27-Sector Synastry Chord',
      taraHarmony: 'Tara Relationship Harmony',
      commFlow: 'Communication Flow',
      firmwareAlign: 'Mutual Life Firmware Alignment',
      bidirMatrix: 'Bidirectional Tara Matrix',
      todaysSharedWindow: "Today's Shared Window",
      todayLabel: 'Today',
      jointVerdict: 'Joint Timing Verdict:',
      jointGreen: 'Both profiles have supportive Tara energy today — green signal for important decisions and open conversations.',
      jointCaution: 'At least one partner is in a heavy or risk Tara today — postpone high-stakes commitments and listen calmly.',
      jointMixed: 'Mixed lunar alignment today — routine collaboration works well, while major disputes should be avoided.',
      sectorPrefix: 'Sector',
      fourPadaAkshar: '4 Pada Name Syllables',
      liveTag: 'LIVE',
      youTag: 'YOU',
      useMyCityBtn: 'Same as My City',
      saveMatchBtn: 'Save Match',
      matchSavedBtn: 'Saved!',
      savedProfilesTitle: 'Saved Match Profiles',
      shareMatchBtn: 'Share Match',
      copyMatchBtn: 'Copy Report',
      copiedMatchBtn: 'Report Copied!',
      stepCountLabel: 'Distance',
      wheelTapHint: 'Tap any of the 27 sectors on the wheel to inspect mutual Tara strength.',
      inspectedSectorTara: 'Selected Sector Tara Impact',
      formCompleteBadge: 'Live Sync Ready',
      formProgressLabel: 'fields ready',
    },
    journey: {
      eyebrow: '108 = 27 × 4 · 112 = 108 + 4 Purushartha Doors',
      title: '112 Doors & 108 Beads Habit Loop',
      listenBead: "Listen to Today's Bead",
      pauseBead: 'Pause Bead Audio',
      todayBeadFormula: "Today's Formula",
      microPracticeLabel: '2 Min Micro-Practice',
      completeBtn: "Complete Today's Bead",
      completedBtn: "Today's Bead Completed",
      completedToast: 'Bead Complete! Progress & streak updated.',
      completedCountLabel: 'Completed',
      activeStreakLabel: 'Active Streak',
      daysUnit: 'Days',
      architectureTitle: 'The 112 Doors Architecture',
      architectureDesc: '27 Nakshatras × 4 Padas = 108 Beads. Complete 27 beads in each quadrant to master Dharma (1–27), Artha (28–54), Kama (55–81), and Moksha (82–108).',
      calendarTitle: '28-Day Bead Consistency Calendar',
      goldDaysUnit: 'Gold Days',
      selectedDayDetail: 'Selected Date Bead Details',
      statusCompleted: 'Completed',
      statusPending: 'Pending Today',
      statusMissed: 'Missed',
      allBeadsTitle: 'All 108 Beads Checklist',
      filterAll: 'All 108',
      filterPending: 'Pending',
      filterDone: 'Completed',
      todayTag: 'TODAY',
    },
    profile: {
      cloudSynced: 'CLOUD SYNCED',
      guestMode: 'GUEST MODE (LOCAL SAVE)',
      logout: 'Logout',
      fullName: 'Full Name',
      namePlaceholder: 'Enter your full name',
      primaryGoal: 'Primary Goal',
      decodeLanguage: 'Decode Language',
      birthPlaceCity: 'Birth Place City',
      dateOfBirth: 'Date of Birth (DD / MM / YYYY)',
      exactBirthTime: 'Exact Birth Time',
      dailyReminderTitle: 'Daily Morning Tara Reminder',
      dailyReminderSub: 'Browser alert for your active Tara and daily decode.',
      on: 'ON',
      off: 'OFF',
      audioEngineTitle: 'Audio Voice Synthesis Engine',
      audioEngineSub: 'Choose instant browser speech or Studio Neural Voice via server Secrets.',
      studioReady: 'Studio Neural Ready',
      instantSpeech: 'Instant Browser Speech',
      webSpeechTitle: 'Instant Browser Speech (Web Speech API)',
      webSpeechDesc: 'Natural voice playback with calm sentence pauses in your chosen language.',
      geminiTtsTitle: 'Studio Neural Voice (Server Gemini TTS)',
      geminiTtsDesc: 'Uses secure server-side Gemini TTS configured via Secrets.',
      inviteTitle: 'Invite a Friend to NakshatraLive',
      inviteDesc: 'Invite friends to calculate their real Birth Nakshatra and daily Tara.',
      whatsappInvite: 'WhatsApp Invite',
      emailInvite: 'Email Invite',
      launchWizard: 'Launch 4-Step Wizard',
      deleteMyData: 'Delete My Data',
      saveRecalculate: 'Save & Recalculate',
      saved: 'Saved!',
      cityWarningBeforeSave: 'Please select a city from the list before saving.',
      reminderNotifPrompt: 'Please allow browser notifications to receive your morning Tara reminder.',
      reminderSetPrefix: 'Reminder set for',
      reminderBlocked: 'Browser notifications are blocked — please allow them in site permissions.',
      reminderPaused: 'Daily reminder paused.',
      starAnimationTitle: 'Star Animation',
      starAnimationSub: 'Turn ON for drifting constellations or OFF for static background stars.',
      lowPowerModeTitle: 'Low Power Mode',
      lowPowerModeSub: 'Reduces animation frame speed and disables shooting stars to save battery.',
    },
    wizard: {
      calculatingLabel: 'Calculating Firmware...',
      readyLabel: 'Decode Ready',
      stepPrefix: 'Step',
      blueprintTitleSuffix: '’s Nakshatra Blueprint',
      personalizeTitle: 'Personalize Your Life Firmware',
      calculatingTitle: 'Calculating Your Nakshatra...',
      calculatingSub: 'Applying Lahiri Ayanamsa · Sidereal Moon · Pada · Tara Bala',
      openDashboard: 'Open My NakshatraLive Dashboard',
      yourNameLabel: 'Full Name',
      yourNamePlaceholder: 'Enter your full name',
      preferredLangLabel: 'Preferred Language',
      dobTitle: 'Date of Birth (DD / MM / YYYY)',
      dayLabel: 'Day',
      monthLabel: 'Month',
      yearLabel: 'Year',
      timeTitle: 'Exact Birth Time (HH : MM + AM/PM)',
      timeWarning: 'Enter exact hospital or birth-certificate time — even a 15-minute error can shift Nakshatra or Pada.',
      cityLabel: 'Birth Place / City',
      selectGoalLabel: 'Select 1 Primary Goal',
      cancel: 'Cancel',
      back: 'Back',
      nextStep: 'Next Step',
      buildDecode: 'Create My Decode',
      enterRequiredWarning: 'Please enter valid Name, Birth Date, Birth Time, and select a Birth City from the list.',
      deleteModalTitle: 'Delete My Data?',
      deleteModalDesc: 'This will permanently delete your birth profile, 108 Beads streak, and cloud progress and sign you out.',
      deleting: 'Deleting...',
      yesDelete: 'Yes, Delete Permanently',
    },
    misc: {
      alertsTitle: "Today's Firmware Alerts",
      beadCompletedAlert: "Today's Bead has been completed!",
      beadPendingAlert: "Take 2 minutes to complete today's Bead.",
      dailyReminderLabel: 'Daily Reminder',
      settingsLink: 'Settings →',
      dataSourcePrefix: 'Calculated with Lahiri Ayanamsa • Real Moon Position • IST',
      updatedLabel: 'Updated',
      footerTagline: 'Original Astronomical System',
      contactLabel: 'Contact',
      initializing: 'NakshatraLive Initializing...',
      calculating: 'Calculating...',
      recoveryTitle: 'NakshatraLive Recovery',
      recoveryDesc: 'The application encountered an unexpected state. Your saved data remains intact.',
      resumeApp: 'Resume App',
    },
    billing: {
      plansEyebrow: 'KUNDLI PDF & PRO TIMING PLANS',
      plansHeading: 'Unlock Full NakshatraLive Reports',
      plansSubtitle: 'Generate printable Unicode Kundli PDFs, 1,300-word Personal Life Summaries, and real 30-day & 365-day Tara forecast calendars.',
      bestValueBadge: 'BEST VALUE · MOST POPULAR',
      currentPlanBadge: 'CURRENT PLAN',
      activePlanLabel: 'Subscription Status',
      expiresOnLabel: 'Expires on',
      noExpiryLabel: 'Active',
      pdfReportsTitle: 'Printable PDF Reports',
      pdfReportsSub: 'Calculated live for your exact Birth Nakshatra, Lagna, Sun, and Lahiri Ayanamsa.',
      reportKundliTitle: 'Full Nakshatra Kundli & Life Summary PDF',
      reportKundliDesc: 'Birth chart coordinates, Lahiri Ayanamsa table, 8-section deep Life Summary (1,300+ words), and 108 Beads record.',
      report30Title: '30-Day Day-Wise Forecast PDF',
      report30Desc: 'Next 30 days calculated Moon Nakshatra, Tara Bala, Gold Energy %, and 1 practical action per day.',
      report365Title: '365-Day Full Year Forecast PDF',
      report365Desc: 'Complete 365-day real astronomy Tara calendar with Gold Energy score for every day ahead.',
      reportYearlyTitle: '12-Month Yearly Strategy PDF',
      reportYearlyDesc: 'Month-by-month best Sampat/Atimitra dates, low-risk dates, and average Gold Energy breakdown.',
      downloadPdfBtn: 'Download PDF',
      downloadingPdfBtn: 'Generating PDF...',
      alreadyDownloadedBadge: 'Already Downloaded (1/1 Used)',
      upgradeToUnlockBtn: 'Unlock with Plan',
      lockedBadge: 'PAID PDF',
      unlockedBadge: 'UNLOCKED',
      paywallTitle: 'This PDF Report Requires a Paid Plan',
      paywallSubtitle: 'Upgrade once or subscribe to unlock instant server-verified Unicode PDF downloads and email/WhatsApp delivery links.',
      paywallCta: 'Pay & Download Now',
      checkoutTitle: 'Complete Secure PayU Payment',
      checkoutSub: 'Instant unlock saved to your account. Test Mode supports UPI, Cards & NetBanking.',
      selectPayMethod: 'Select PayU Payment Method',
      methodPayuUpi: 'UPI (GPay / PhonePe / ID)',
      methodPayuCard: 'Credit / Debit Card',
      methodPayuNb: 'NetBanking',
      payuGatewayBtn: 'Pay Now via PayU Payment Link',
      payuTestBadge: 'PAYU TEST MODE',
      payuVpaLabel: 'Test UPI ID / VPA',
      payuCardLabel: 'PayU Test Card (Autofilled)',
      payuBankLabel: 'Select Test Bank',
      payuTestHint: 'Pay securely using the PayU Sandbox Payment Link generated for your account.',
      confirmPaySuccessBtn: 'Complete PayU Payment',
      simulateFailBtn: 'Test Payment Failure',
      paymentProcessing: 'Verifying payment & activating plan...',
      paymentFailedMsg: 'Payment failed — please try again. Your plan was not changed.',
      paymentSuccessTitle: 'Payment Confirmed!',
      paymentSuccessDesc: 'Your plan is active and verified. Download your Unicode PDF right away or share the link.',
      downloadNowBtn: 'Download PDF Now',
      emailPdfLinkBtn: 'Send Link via Email',
      whatsappPdfLinkBtn: 'Send via WhatsApp',
      retryPayBtn: 'Retry Payment',
      closeBtn: 'Close',
      wordCountNote: '1,300+ words · Full Unicode Devanagari & English',
      oneTimeExhaustedMsg: 'Your 1-time Kundli PDF download has already been used. Upgrade to Monthly Pro or Yearly Pro for unlimited PDFs.',
      signInRequiredForBilling: 'Please sign in with Google or Email to unlock verified cloud PDF downloads and subscription sync.',
      useTestCardTitle: 'Use Test Card',
      useTestCardBtn: 'Use Test Card',
      testCardCopiedMsg: 'Test card copied! Paste these details on the PayU Payment Link page.',
      copyLabel: 'Copy',
      copiedLabel: 'Copied',
      verifyReturnBtn: 'Verify Payment Link Status',
      waitingPayuReturn: 'Complete payment on the PayU Payment Link — OAuth verification checks status automatically.',
      verifyFailedPrefix: 'PayU Verify Failed',
      hashVerifyNote: 'Plan & PDF unlock only after PayU Payment Links Verify API confirms status == success.',
      paymentRequiredMsg: 'Payment Required — Complete PayU payment to unlock and download this Kundli PDF.',
      namePopupTitle: 'Apna Poora Naam likho',
      namePopupDesc: 'Your Personal Nakshatra Kundli PDF requires your full name for the cover header and every page footer.',
      nameInputLabel: 'Full Name (for PDF Kundli)',
      nameInputPlaceholder: 'Enter your full name',
      saveAndDownloadBtn: 'Save Name & Download PDF',
      nameValidationErr: 'Please enter your valid full name before generating the PDF.',
    },
    ideology: {
      pageTitle: 'Explore Our Ideology',
      featuredTopics: 'Featured Topics',
      newThisWeekBadge: '★ NEW THIS WEEK',
      readBtn: 'Read',
      readingBtn: 'Reading',
      weekLabelPrefix: 'Week',
      refreshesMondayNote: 'Updates automatically every Monday at 7:00 AM IST',
      publishedLabel: 'Published',
      wordsLabel: 'words',
      comingSoonTitle: 'Coming Soon',
      comingSoonDesc: 'This weekly edition is scheduled in our upcoming Monday 7:00 AM IST release queue. Open the active week below to read now.',
      checkCurrentWeekBtn: 'Open Active Week Article',
      likeBtn: 'Like',
      likedBtn: 'Liked',
      saveBtn: 'Save',
      savedBtn: 'Saved',
      shareBtn: 'Share Link',
      shareWhatsappBtn: 'WhatsApp',
      copiedLinkToast: 'Article link copied!',
      connectionMissingBirth: 'Enter your Birth Date, Exact Birth Time, and Birth City to see how this ideology connects to your Janma Nakshatra.',
      connectionCtaBtn: 'Create My Decode',
      tabThisWeek: 'Weekly Reader',
      tabSaved: 'Saved Articles',
      tabArchive: '52-Week Queue',
      savedEmptyTitle: 'No Saved Articles Yet',
      savedEmptyDesc: 'Tap Save on any ideology essay to keep it synced to your personal NakshatraLive library.',
      mondayAlertTitle: 'Monday 7:00 AM Weekly Push Alert',
      mondayAlertSub: 'Receive an alert every Monday morning when a fresh Ideology essay unlocks.',
      enableAlertBtn: 'Enable Monday Alert',
      alertEnabledBadge: 'Monday 7 AM Alert Active',
      alertBlockedMsg: 'Browser notifications are blocked in site settings.',
      syncQueueBtn: 'Sync 52-Week Queue to Firestore',
      syncingQueueBtn: 'Syncing 52 Articles...',
      queueSyncedMsg: '52-week ideology queue synced to Firestore.',
      topicMoonTitle: 'Moon is RAM',
      topicMoonDesc: 'Your transiting Moon acts like high-speed emotional working memory, never a fixed life sentence.',
      topicFirmwareTitle: '27 Nakshatra - Your Life Firmware',
      topicFirmwareDesc: 'Twenty-seven lunar sectors × four Padas give 108-sector precision far beyond twelve broad signs.',
      topicScareTitle: 'Why We Never Scare You',
      topicScareDesc: 'Astrology should lower anxiety and build calm timing clarity — never sell fear or costly panic rituals.',
      closeReaderBtn: 'Back to Weekly Spotlight',
    },
  },

  Hindi: {
    nav: {
      home: 'होम',
      decode: 'डिकोड',
      journey: '108 यात्रा',
      journeyShort: '108',
      ideology: 'विचारधारा',
      profile: 'प्रोफाइल',
    },
    langScreen: {
      badge: 'चरण 1 · भाषा चुनें',
      title: 'अपनी भाषा चुनें',
      subtitle: 'पूरा NakshatraLive ऐप, आज का Tara मार्गदर्शन और ऑडियो आवाज़ तुरंत आपकी चुनी हुई भाषा में बदल जाएगा।',
      englishDesc: 'पूर्ण अंग्रेज़ी भाषा और आवाज़',
      hindiDesc: 'शुद्ध देवनागरी हिन्दी भाषा और आवाज़',
      hinglishDesc: 'बोलचाल की रोमन हिन्दी और अंग्रेज़ी',
      continueNote: 'आप प्रोफाइल में जाकर कभी भी भाषा बदल सकते हैं।',
    },
    emptyState: {
      badge: 'जन्म विवरण आवश्यक',
      title: 'अभी कोई डेटा नहीं है',
      subtitle: 'अभी कोई जन्म डेटा उपलब्ध नहीं है। अपना वास्तविक 27-नक्षत्र डिकोड बनाने के लिए कृपया नाम, जन्म तिथि, सटीक समय और जन्म शहर दर्ज करें।',
      ctaButton: 'अपना डिकोड बनाएं',
      liveMoonLabel: 'आज का लाइव चंद्र (भारतीय समय)',
    },
    goals: {
      Paisa: 'धन',
      Career: 'करियर',
      Love: 'प्रेम',
      Health: 'स्वास्थ्य',
      Study: 'अध्ययन',
    },
    doors: {
      'Dharma Door': 'धर्म द्वार',
      'Artha Door': 'अर्थ द्वार',
      'Kama Door': 'काम द्वार',
      'Moksha Door': 'मोक्ष द्वार',
    },
    auth: {
      tagline: '27 नक्षत्र प्रणाली · आपका जीवन तंत्र',
      heroTitlePrefix: 'मेरा आज का',
      heroTitleAccent: 'डिकोड',
      heroDesc: 'लाइव चंद्र गोचर, तारा निर्णय स्पष्टता और 108 माला दैनिक अभ्यास — आपके खाते में सुरक्षित।',
      secureAccess: 'सुरक्षित प्रवेश',
      chooseAccount: 'अपना खाता चुनें',
      emailSignInTitle: 'ईमेल से प्रवेश करें',
      createAccountTitle: 'नया खाता बनाएं',
      resetPasswordTitle: 'पासवर्ड रीसेट करें',
      continueGoogle: 'गूगल से आगे बढ़ें',
      continueEmail: 'ईमेल से आगे बढ़ें',
      orTry: 'या',
      continueGuest: '',
      syncNote: 'गूगल या ईमेल से लॉगिन करने पर आपका जन्म विवरण और 108 माला प्रगति क्लाउड में सुरक्षित रहती है।',
      yourName: 'आपका नाम',
      namePlaceholder: 'अपना पूरा नाम लिखें',
      emailAddress: 'ईमेल पता',
      password: 'पासवर्ड',
      forgotPassword: 'पासवर्ड भूल गए?',
      passwordPlaceholder: 'कम से कम 6 अक्षर',
      pleaseWait: 'कृपया प्रतीक्षा करें...',
      sendResetLink: 'रीसेट लिंक भेजें',
      createAccountBtn: 'खाता बनाएं',
      signInBtn: 'प्रवेश करें',
      backToOptions: '← सभी विकल्पों पर वापस जाएं',
      newUserPrompt: 'नए उपयोगकर्ता? खाता बनाएं',
      existingUserPrompt: 'पहले से खाता है? प्रवेश करें',
      resetSentInfo: 'पासवर्ड रीसेट लिंक आपके ईमेल पर भेज दिया गया है।',
      errPopupClosed: 'गूगल लॉगिन विंडो बंद हो गई। कृपया पुनः प्रयास करें।',
      errOpNotAllowed: 'ईमेल लॉगिन अभी सक्रिय नहीं है। कृपया गूगल से प्रवेश करें।',
      errInvalidCred: 'ईमेल या पासवर्ड गलत है। कृपया पुनः जांचें।',
      errEmailInUse: 'यह ईमेल पहले से पंजीकृत है। कृपया प्रवेश करें।',
      errWeakPass: 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।',
      errInvalidEmail: 'कृपया सही ईमेल पता दर्ज करें।',
      errGeneric: 'लॉगिन में समस्या आई। कृपया पुनः प्रयास करें।',
    },
    home: {
      welcomeBack: 'पुनः स्वागत है',
      liveTelemetry: 'लाइव चंद्र गणना (भारतीय समय)',
      heroTitlePrefix: 'मेरा आज का',
      heroTitleAccent: 'डिकोड',
      heroLeadStart: 'आज चंद्र',
      heroLeadMiddle: 'नक्षत्र में है — आपकी',
      heroLeadEnd: 'सक्रिय है',
      viewDecodeBtn: 'मेरा डिकोड देखें',
      askSaathiBtn: 'बोल के पूछें',
      goldEnergyLabel: 'आज की स्वर्ण ऊर्जा',
      janmaSectorLabel: 'जन्म नक्षत्र',
      padaLabel: 'पद',
      aksharLabel: 'नाम अक्षर',
      editBirthDetails: 'जन्म विवरण बदलें',
      setBirthDetails: 'जन्म विवरण भरें →',
      liveMoonTag: 'लाइव चंद्र',
      myJanmaTag: 'मेरा जन्म',
      siderealUnit: 'निरयण',
      liveMoonCardTitle: 'लाइव चंद्र',
      liveBadge: 'लाइव',
      lordLabel: 'स्वामी',
      moonPhaseLabel: 'चंद्र कला',
      illuminationLabel: 'प्रकाश',
      mySectorCardTitle: 'मेरा नक्षत्र',
      planetLabel: 'ग्रह',
      elementLabel: 'तत्व',
      ganaLabel: 'गण',
      todaysDecodeCardTitle: 'आज का डिकोड',
      beadPrefix: 'माला',
      playingStatus: 'चल रहा है...',
      preparingVoice: 'आवाज़ तैयार हो रही है...',
      offlineClearVoice: 'ऑफ़लाइन स्पष्ट आवाज़',
      retryVoice: 'दोबारा सुनें',
      femaleLabel: 'महिला',
      maleLabel: 'पुरुष',
      pauseLabel: 'रोकें',
      resumeLabel: 'चलाएं',
      stopLabel: 'बंद करें',
      dailyTaraPrefix: 'दैनिक Tara डिकोड:',
      tithiLabel: 'तिथि',
      yogaLabel: 'योग',
      karanaLabel: 'करण',
      todaysTaraHeader: 'आज की Tara',
      todaysActionHeader: 'आज का 1 कार्य',
      focusSuffix: 'लक्ष्य',
      doThisTitle: 'आज करें',
      avoidThisTitle: 'आज न करें',
      whatsappShare: 'व्हाट्सएप पर भेजें',
      emailShare: 'ईमेल पर भेजें',
      copyLink: 'लिंक कॉपी करें',
      copied: 'कॉपी हो गया!',
      fullDecodeLink: 'पूरा 3-स्तरीय डिकोड और कुंडली',
      compatShortcutBtn: 'नक्षत्र मिलान जांच',
      pillarsEyebrow: 'NakshatraLive मुख्य संरचना',
      pillarsHeading: 'सटीकता, आवाज़ और दैनिक अभ्यास पर आधारित',
      p1Tag: '01 · 108-भाग सटीकता',
      p1Title: '27 नक्षत्र × 4 पद',
      p1Desc: 'सामान्य 12 राशियों के बजाय NakshatraLive आपका सटीक निरयण चंद्र अंश, पद, नाम अक्षर और दैनिक Tara गणना करता है।',
      p2Tag: '02 · 112 द्वार अभ्यास चक्र',
      p2Title: '2 मिनट दैनिक माला',
      p2Desc: 'धर्म, अर्थ, काम और मोक्ष द्वार के माध्यम से प्रतिदिन 2 मिनट का सटीक कर्म अभ्यास पूरा करें।',
      p3Tag: '03 · आवाज़ आधारित स्पष्टता',
      p3Title: 'हिन्दी, हिंग्लिश और अंग्रेज़ी ऑडियो',
      p3Desc: 'अपनी पसंद की भाषा और गति में दैनिक Tara सारांश और माला मार्गदर्शन सुनें।',
      tapToExpand: 'विस्तृत गणना और गोचर टिप्पणी देखने के लिए टैप करें',
      tapToCollapse: 'विवरण बंद करें',
      calculatedByLahiri: 'लहरी अयनांश द्वारा गणना',
      sunriseLabel: 'सूर्योदय',
      sunsetLabel: 'सूर्यास्त',
      lagnaLabel: 'लग्न',
      jdLabel: 'जूलियन दिवस',
      tropicalMoonLabel: 'सायन Moon',
      ayanamsaValueLabel: 'लहरी अयनांश',
      taraFormulaLabel: 'Tara अंतर',
      transitNoteLabel: 'लाइव गोचर टिप्पणी',
      goldEnergyScoreLabel: 'स्वर्ण ऊर्जा',
      downloadKundliPdfBtn: 'संपूर्ण PDF डाउनलोड करें',
    },
    decode: {
      eyebrow: 'व्यक्तिगत जीवन तंत्र खाका',
      titleSuffix: ' का 27-नक्षत्र डिकोड',
      listenDecode: 'मेरा डिकोड सुनें',
      pauseDecode: 'डिकोड ऑडियो रोकें',
      generatingVoice: 'आवाज़ तैयार हो रही है...',
      subPersonal: 'व्यक्तिगत डिकोड',
      subChart: 'कुंडली चक्र',
      subMatch: 'मिलान जांच',
      subDirectory: '27 नक्षत्र सूची',
      janmaLabel: 'जन्म नक्षत्र',
      naamAksharTitle: 'आपका नाम अक्षर',
      degreeSpan: 'अंश सीमा',
      rulingPlanet: 'स्वामी ग्रह',
      element: 'तत्व',
      quality: 'स्वभाव',
      gana: 'गण',
      symbol: 'प्रतीक',
      deity: 'अधिष्ठाता देवता',
      layer1Title: 'स्तर 1 · चंद्र नक्षत्र (मन)',
      layer1Desc: 'आपकी भावनात्मक प्रकृति, सहज प्रवृत्ति और दैनिक Tara आधार।',
      layer2Title: 'स्तर 2 · लग्न नक्षत्र (जीवन पथ)',
      layer2Desc: 'लग्न — दुनिया आपको कैसे देखती है और कार्यक्षेत्र की दिशा क्या है।',
      layer3Title: 'स्तर 3 · सूर्य नक्षत्र (आत्मा)',
      layer3Desc: 'सूर्य केंद्र — आपकी इच्छाशक्ति, नेतृत्व और दीर्घकालिक धर्म दिशा।',
      todaysLiveTara: 'आज की लाइव Tara',
      lagnaKundliTitle: 'उत्तर भारतीय लग्न कुंडली',
      ayanamsaLabel: 'अयनांश',
      legendLagna: 'लग्न',
      legendJanmaMoon: 'जन्म Moon',
      legendNatalSun: 'जन्म सूर्य',
      legendLiveMoon: 'लाइव Moon',
      coordsTitle: '3-स्तरीय नक्षत्र निर्देशांक',
      editBirthBtn: 'जन्म विवरण बदलें',
      colLayer: 'स्तर',
      colNakshatra: 'नक्षत्र',
      colPada: 'पद',
      colRashi: 'राशि',
      colDeg: 'निरयण अंश',
      layerMoonRow: 'Moon (मन)',
      layerLagnaRow: 'लग्न (जीवन पथ)',
      layerSunRow: 'सूर्य (आत्मा)',
      layerLiveRow: 'लाइव गोचर Moon',
      birthDateLabel: 'जन्म तिथि',
      exactTimeLabel: 'सटीक समय',
      birthCityLabel: 'जन्म शहर',
      coordinatesLabel: 'निर्देशांक',
      moonRashiLabel: 'चंद्र राशि',
      lagnaRashiLabel: 'लग्न',
      suryaRashiLabel: 'सूर्य राशि',
      birthDetailsUsedTitle: 'गणना के लिए उपयोग किए गए जन्म विवरण',
      compatEyebrow: 'द्वि-दिशात्मक Tara मिलान · 3-स्तरीय समन्वय',
      compatTitle: 'नक्षत्र मिलान इंजन',
      listenMatch: 'मिलान विवरण सुनें',
      pauseMatch: 'मिलान ऑडियो रोकें',
      secondProfileTitle: 'द्वितीय जन्म विवरण',
      secondProfileSub: 'आपके जन्म नक्षत्र से दूसरे व्यक्ति की Tara, तत्व और संवाद समन्वय की गणना करता है।',
      resetBtn: 'साफ़ करें',
      alignContext: 'संबंध का प्रकार',
      ctxRomantic: 'प्रेम / विवाह',
      ctxCofounder: 'व्यापार साझेदार',
      ctxFriendship: 'मित्रता',
      ctxProperty: 'प्रॉपर्टी योग',
      partnerNameLabel: 'व्यक्ति / साथी का नाम',
      partnerNamePlaceholder: 'नाम लिखें',
      partnerCityLabel: 'जन्म शहर',
      partnerDobLabel: 'जन्म तिथि (दिन / माह / वर्ष)',
      partnerTimeLabel: 'सटीक जन्म समय',
      enterPartnerPrompt: 'नक्षत्र मिलान देखने के लिए साथी का नाम, जन्म तिथि, सटीक जन्म समय और सूची से शहर चुनें।',
      synastryChordTitle: '27-नक्षत्र समन्वय चक्र',
      taraHarmony: 'Tara संबंध सामंजस्य',
      commFlow: 'संवाद प्रवाह',
      firmwareAlign: 'पारस्परिक जीवन तालमेल',
      bidirMatrix: 'द्वि-दिशात्मक Tara तालिका',
      todaysSharedWindow: 'आज की साझा स्थिति',
      todayLabel: 'आज',
      jointVerdict: 'संयुक्त समय निर्णय:',
      jointGreen: 'आज दोनों की Tara शुभ है — महत्वपूर्ण निर्णयों और संवाद के लिए उत्तम समय।',
      jointCaution: 'आज कम से कम एक साथी की Tara भारी है — बड़े निर्णय टालें और धैर्य रखें।',
      jointMixed: 'आज मिश्रित स्थिति है — नियमित कार्य सुचारु रहेंगे, वाद-विवाद से बचें।',
      sectorPrefix: 'नक्षत्र',
      fourPadaAkshar: '4 पद नाम अक्षर',
      liveTag: 'लाइव',
      youTag: 'आप',
      useMyCityBtn: 'मेरा जन्म शहर चुनें',
      saveMatchBtn: 'मिलान सहेजें',
      matchSavedBtn: 'सहेजा गया!',
      savedProfilesTitle: 'सहेजे गए मिलान विवरण',
      shareMatchBtn: 'रिपोर्ट भेजें',
      copyMatchBtn: 'रिपोर्ट कॉपी करें',
      copiedMatchBtn: 'रिपोर्ट कॉपी हुई!',
      stepCountLabel: 'अंतर',
      wheelTapHint: 'चक्र के किसी भी 27 नक्षत्र खंड पर क्लिक करके पारस्परिक Tara प्रभाव देखें।',
      inspectedSectorTara: 'चयनित नक्षत्र का Tara प्रभाव',
      formCompleteBadge: 'लाइव मिलान तैयार',
      formProgressLabel: 'विवरण पूर्ण',
    },
    journey: {
      eyebrow: '108 = 27 × 4 · 112 = 108 + 4 पुरुषार्थ द्वार',
      title: '112 द्वार और 108 माला आदत चक्र',
      listenBead: 'आज की माला सुनें',
      pauseBead: 'माला ऑडियो रोकें',
      todayBeadFormula: 'आज का सूत्र',
      microPracticeLabel: '2 मिनट का सूक्ष्म अभ्यास',
      completeBtn: 'आज की माला पूरी करें',
      completedBtn: 'आज की माला पूरी हुई',
      completedToast: 'आज की माला पूरी हुई! प्रगति सुरक्षित हो गई।',
      completedCountLabel: 'पूर्ण',
      activeStreakLabel: 'लगातार दिन',
      daysUnit: 'दिन',
      architectureTitle: '112 द्वार संरचना',
      architectureDesc: '27 नक्षत्र × 4 पद = 108 माला। धर्म (1–27), अर्थ (28–54), काम (55–81) और मोक्ष (82–108) के 27-27 चरण पूर्ण करें।',
      calendarTitle: '28-दिवसीय निरंतरता कैलेंडर',
      goldDaysUnit: 'स्वर्ण दिवस',
      selectedDayDetail: 'चयनित तिथि का माला विवरण',
      statusCompleted: 'पूर्ण',
      statusPending: 'आज शेष',
      statusMissed: 'छूटा हुआ',
      allBeadsTitle: 'सभी 108 माला सूची',
      filterAll: 'सभी 108',
      filterPending: 'बाकी',
      filterDone: 'पूर्ण',
      todayTag: 'आज',
    },
    profile: {
      cloudSynced: 'क्लाउड से जुड़ा',
      guestMode: 'अतिथि मोड (स्थानीय)',
      logout: 'लॉगआउट',
      fullName: 'पूरा नाम',
      namePlaceholder: 'अपना पूरा नाम लिखें',
      primaryGoal: 'मुख्य लक्ष्य',
      decodeLanguage: 'भाषा चुनें',
      birthPlaceCity: 'जन्म शहर',
      dateOfBirth: 'जन्म तिथि (दिन / माह / वर्ष)',
      exactBirthTime: 'सटीक जन्म समय',
      dailyReminderTitle: 'रोज सुबह Tara रिमाइंडर',
      dailyReminderSub: 'आपकी सक्रिय Tara के लिए सुबह का ब्राउज़र अलर्ट।',
      on: 'चालू',
      off: 'बंद',
      audioEngineTitle: 'ऑडियो आवाज़ इंजन',
      audioEngineSub: 'तुरंत ब्राउज़र आवाज़ या सर्वर न्यूरल आवाज़ चुनें।',
      studioReady: 'स्टूडियो आवाज़ तैयार',
      instantSpeech: 'तुरंत ब्राउज़र आवाज़',
      webSpeechTitle: 'तुरंत ब्राउज़र आवाज़',
      webSpeechDesc: 'चुनी हुई भाषा में शांत विराम के साथ तुरंत आवाज़।',
      geminiTtsTitle: 'स्टूडियो न्यूरल आवाज़',
      geminiTtsDesc: 'सुरक्षित सर्वर आधारित उच्च गुणवत्ता वाली आवाज़।',
      inviteTitle: 'मित्र को NakshatraLive पर आमंत्रित करें',
      inviteDesc: 'अपने मित्रों को उनका वास्तविक जन्म नक्षत्र और आज की Tara देखने के लिए भेजें।',
      whatsappInvite: 'व्हाट्सएप आमंत्रण',
      emailInvite: 'ईमेल आमंत्रण',
      launchWizard: '4-चरणीय विज़ार्ड खोलें',
      deleteMyData: 'मेरा डेटा हटाएं',
      saveRecalculate: 'सहेजें और पुनः गणना करें',
      saved: 'सहेजा गया!',
      cityWarningBeforeSave: 'सहेजने से पहले कृपया सूची से अपना जन्म शहर चुनें।',
      reminderNotifPrompt: 'सुबह का Tara अलर्ट पाने के लिए ब्राउज़र सूचना की अनुमति दें।',
      reminderSetPrefix: 'रिमाइंडर समय निर्धारित:',
      reminderBlocked: 'सूचनाएं अवरुद्ध हैं — कृपया ब्राउज़र अनुमति में चालू करें।',
      reminderPaused: 'दैनिक रिमाइंडर बंद किया गया।',
      starAnimationTitle: 'तारा एनीमेशन',
      starAnimationSub: 'तारा मंडलों की शांत गति चालू करें या स्थिर पृष्ठभूमि के लिए बंद करें।',
      lowPowerModeTitle: 'कम बैटरी मोड',
      lowPowerModeSub: 'बैटरी बचाने के लिए एनीमेशन गति कम करता है और टूटता तारा बंद करता है।',
    },
    wizard: {
      calculatingLabel: 'गणना हो रही है...',
      readyLabel: 'डिकोड तैयार है',
      stepPrefix: 'चरण',
      blueprintTitleSuffix: ' का नक्षत्र खाका',
      personalizeTitle: 'अपना जीवन तंत्र विवरण भरें',
      calculatingTitle: 'आपका नक्षत्र निकाला जा रहा है...',
      calculatingSub: 'लहरी अयनांश · निरयण Moon · पद · Tara गणना',
      openDashboard: 'मेरा NakshatraLive डैशबोर्ड खोलें',
      yourNameLabel: 'पूरा नाम',
      yourNamePlaceholder: 'अपना पूरा नाम लिखें',
      preferredLangLabel: 'पसंदीदा भाषा',
      dobTitle: 'जन्म तिथि (दिन / माह / वर्ष)',
      dayLabel: 'दिन',
      monthLabel: 'माह',
      yearLabel: 'वर्ष',
      timeTitle: 'सटीक जन्म समय (घंटा : मिनट + सुबह/शाम)',
      timeWarning: 'अस्पताल या जन्म प्रमाणपत्र का सटीक समय भरें — 15 मिनट के अंतर से भी नक्षत्र या पद बदल सकता है।',
      cityLabel: 'जन्म शहर',
      selectGoalLabel: '1 मुख्य लक्ष्य चुनें',
      cancel: 'रद्द करें',
      back: 'पीछे',
      nextStep: 'अगला चरण',
      buildDecode: 'मेरा डिकोड बनाएं',
      enterRequiredWarning: 'कृपया सही नाम, जन्म तिथि, जन्म समय भरें और सूची से शहर चुनें।',
      deleteModalTitle: 'मेरा डेटा हटाएं?',
      deleteModalDesc: 'इससे आपका जन्म विवरण, 108 माला प्रगति और क्लाउड डेटा स्थायी रूप से हट जाएगा।',
      deleting: 'हटाया जा रहा है...',
      yesDelete: 'हाँ, स्थायी रूप से हटाएं',
    },
    misc: {
      alertsTitle: 'आज की मुख्य सूचनाएं',
      beadCompletedAlert: 'आज की माला पूरी हो चुकी है!',
      beadPendingAlert: 'आज की माला पूरी करने के लिए 2 मिनट निकालें।',
      dailyReminderLabel: 'दैनिक रिमाइंडर',
      settingsLink: 'सेटिंग्स →',
      dataSourcePrefix: 'लहरी अयनांश • वास्तविक Moon स्थिति • भारतीय समय से गणना',
      updatedLabel: 'अद्यतन',
      footerTagline: 'मौलिक खगोलीय प्रणाली',
      contactLabel: 'संपर्क',
      initializing: 'NakshatraLive प्रारंभ हो रहा है...',
      calculating: 'गणना हो रही है...',
      recoveryTitle: 'NakshatraLive पुनर्स्थापना',
      recoveryDesc: 'ऐप में अस्थायी त्रुटि आई। आपका सहेजा गया डेटा सुरक्षित है।',
      resumeApp: 'पुनः प्रारंभ करें',
    },
    billing: {
      plansEyebrow: 'कुंडली PDF और प्रो प्लान',
      plansHeading: 'अपनी संपूर्ण NakshatraLive रिपोर्ट अनलॉक करें',
      plansSubtitle: 'प्रिंट करने योग्य शुद्ध देवनागरी PDF, 1,300+ शब्दों का व्यक्तिगत जीवन सारांश तथा 30 और 365 दिनों का वास्तविक Tara भविष्यफल डाउनलोड करें।',
      bestValueBadge: 'सर्वोत्तम मूल्य · सर्वाधिक लोकप्रिय',
      currentPlanBadge: 'सक्रिय प्लान',
      activePlanLabel: 'सदस्यता स्थिति',
      expiresOnLabel: 'समाप्ति तिथि',
      noExpiryLabel: 'सक्रिय',
      pdfReportsTitle: 'डाउनलोड योग्य PDF रिपोर्ट',
      pdfReportsSub: 'आपके सटीक जन्म नक्षत्र, लग्न, सूर्य और लहरी अयनांश के आधार पर तैयार।',
      reportKundliTitle: 'संपूर्ण नक्षत्र कुंडली और जीवन सारांश PDF',
      reportKundliDesc: 'जन्म विवरण तालिका, लहरी अयनांश गणना, 8-खंड जीवन सारांश (1,300+ शब्द) और 108 माला प्रगति।',
      report30Title: '30-दिवसीय दैनिक भविष्यफल PDF',
      report30Desc: 'अगले 30 दिनों का वास्तविक Moon नक्षत्र, Tara, स्वर्ण ऊर्जा % और प्रतिदिन 1 ठोस कार्य।',
      report365Title: '365-दिवसीय संपूर्ण वर्ष रिपोर्ट PDF',
      report365Desc: 'पूरे 365 दिनों की वास्तविक खगोलीय Tara तालिका और स्वर्ण ऊर्जा स्कोर।',
      reportYearlyTitle: '12-मासिक वार्षिक रणनीति PDF',
      reportYearlyDesc: 'माह-दर-माह शुभ संपत व अतिमित्र तिथियां, सावधानी की तिथियां और औसत स्वर्ण ऊर्जा।',
      downloadPdfBtn: 'PDF डाउनलोड करें',
      downloadingPdfBtn: 'PDF तैयार हो रहा है...',
      alreadyDownloadedBadge: 'पहले ही डाउनलोड हो चुका (1/1 उपयोग)',
      upgradeToUnlockBtn: 'प्लान से अनलॉक करें',
      lockedBadge: 'पेड PDF',
      unlockedBadge: 'अनलॉक',
      paywallTitle: 'यह PDF रिपोर्ट पेड प्लान में उपलब्ध है',
      paywallSubtitle: 'संपूर्ण देवनागरी PDF डाउनलोड और ईमेल/व्हाट्सएप लिंक अनलॉक करने के लिए नीचे से प्लान चुनें।',
      paywallCta: 'भुगतान करें और PDF डाउनलोड करें',
      checkoutTitle: 'सुरक्षित PayU भुगतान पूरा करें',
      checkoutSub: 'तुरंत अनलॉक आपके खाते में सुरक्षित होगा। टेस्ट मोड में UPI, कार्ड व नेटबैंकिंग उपलब्ध हैं।',
      selectPayMethod: 'PayU भुगतान माध्यम चुनें',
      methodPayuUpi: 'UPI (GPay / PhonePe / आईडी)',
      methodPayuCard: 'क्रेडिट / डेबिट कार्ड',
      methodPayuNb: 'नेटबैंकिंग',
      payuGatewayBtn: 'PayU पेमेंट लिंक से भुगतान करें',
      payuTestBadge: 'PAYU टेस्ट मोड',
      payuVpaLabel: 'टेस्ट UPI आईडी / VPA',
      payuCardLabel: 'PayU टेस्ट कार्ड (ऑटो-भरा हुआ)',
      payuBankLabel: 'टेस्ट बैंक चुनें',
      payuTestHint: 'आपके खाते के लिए बने PayU सैंडबॉक्स पेमेंट लिंक से सुरक्षित भुगतान करें।',
      confirmPaySuccessBtn: 'PayU भुगतान पूर्ण करें',
      simulateFailBtn: 'भुगतान विफलता जांचें',
      paymentProcessing: 'भुगतान सत्यापित होकर प्लान सक्रिय हो रहा है...',
      paymentFailedMsg: 'भुगतान असफल रहा, कृपया पुनः प्रयास करें। आपका प्लान नहीं बदला गया।',
      paymentSuccessTitle: 'भुगतान सफल रहा!',
      paymentSuccessDesc: 'आपका प्लान सक्रिय हो गया है। अब आप तुरंत अपनी PDF डाउनलोड कर सकते हैं या लिंक भेज सकते हैं।',
      downloadNowBtn: 'अभी PDF डाउनलोड करें',
      emailPdfLinkBtn: 'ईमेल पर लिंक भेजें',
      whatsappPdfLinkBtn: 'व्हाट्सएप पर भेजें',
      retryPayBtn: 'पुनः भुगतान करें',
      closeBtn: 'बंद करें',
      wordCountNote: '1,300+ शब्द · शुद्ध हिन्दी देवनागरी और अंग्रेज़ी PDF',
      oneTimeExhaustedMsg: 'आपका 1-बार का कुंडली PDF डाउनलोड उपयोग हो चुका है। असीमित PDF के लिए मंथली या वार्षिक प्रो चुनें।',
      signInRequiredForBilling: 'सत्यापित क्लाउड PDF और सदस्यता सहेजने के लिए कृपया गूगल या ईमेल से साइन-इन करें।',
      useTestCardTitle: 'Use Test Card (टेस्ट कार्ड विवरण)',
      useTestCardBtn: 'Use Test Card',
      testCardCopiedMsg: 'टेस्ट कार्ड कॉपी हो गया! PayU पेमेंट लिंक पेज पर यही विवरण दर्ज करें।',
      copyLabel: 'कॉपी',
      copiedLabel: 'कॉपी हुआ',
      verifyReturnBtn: 'पेमेंट लिंक स्थिति सत्यापित करें',
      waitingPayuReturn: 'PayU पेमेंट लिंक पर भुगतान पूरा करें — OAuth स्थिति सत्यापन स्वतः चलेगा।',
      verifyFailedPrefix: 'PayU सत्यापन विफल',
      hashVerifyNote: 'प्लान और PDF केवल PayU Payment Links Verify API द्वारा स्थिति success होने के बाद ही अनलॉक होंगे।',
      paymentRequiredMsg: 'Payment Required — इस कुंडली PDF को डाउनलोड करने के लिए पहले PayU भुगतान पूरा करें।',
      namePopupTitle: 'Apna Poora Naam likho',
      namePopupDesc: 'आपकी व्यक्तिगत नक्षत्र कुंडली PDF के पहले पृष्ठ और हर पृष्ठ के फ़ुटर पर आपका पूरा नाम प्रिंट होगा।',
      nameInputLabel: 'पूरा नाम (PDF कुंडली के लिए)',
      nameInputPlaceholder: 'अपना पूरा नाम लिखें',
      saveAndDownloadBtn: 'नाम सहेजें और PDF डाउनलोड करें',
      nameValidationErr: 'PDF बनाने से पहले कृपया अपना सही पूरा नाम लिखें।',
    },
    ideology: {
      pageTitle: 'हमारी विचारधारा जानें',
      featuredTopics: 'प्रमुख विषय',
      newThisWeekBadge: '★ इस सप्ताह नया',
      readBtn: 'पढ़ें',
      readingBtn: 'पढ़ रहे हैं',
      weekLabelPrefix: 'सप्ताह',
      refreshesMondayNote: 'हर सोमवार सुबह 7:00 बजे स्वतः अपडेट होता है',
      publishedLabel: 'प्रकाशन',
      wordsLabel: 'शब्द',
      comingSoonTitle: 'शीघ्र आ रहा है',
      comingSoonDesc: 'यह साप्ताहिक लेख आगामी सोमवार सुबह 7:00 बजे की कतार में निर्धारित है। वर्तमान सप्ताह का लेख पढ़ने के लिए नीचे क्लिक करें।',
      checkCurrentWeekBtn: 'इस सप्ताह का लेख खोलें',
      likeBtn: 'पसंद',
      likedBtn: 'पसंद किया',
      saveBtn: 'सहेजें',
      savedBtn: 'सहेजा गया',
      shareBtn: 'लिंक साझा करें',
      shareWhatsappBtn: 'व्हाट्सएप',
      copiedLinkToast: 'लेख का लिंक कॉपी हो गया!',
      connectionMissingBirth: 'अपने जन्म नक्षत्र से व्यक्तिगत संबंध देखने के लिए कृपया जन्म तिथि, सटीक समय और शहर दर्ज करें।',
      connectionCtaBtn: 'अपना डिकोड बनाएं',
      tabThisWeek: 'साप्ताहिक लेख',
      tabSaved: 'सहेजे गए लेख',
      tabArchive: '52-सप्ताह सूची',
      savedEmptyTitle: 'अभी कोई लेख सहेजा नहीं गया',
      savedEmptyDesc: 'अपने व्यक्तिगत संग्रह में सहेजने के लिए किसी भी लेख पर सहेजें बटन दबाएं।',
      mondayAlertTitle: 'सोमवार सुबह 7:00 बजे साप्ताहिक अलर्ट',
      mondayAlertSub: 'नया विचारधारा लेख आते ही हर सोमवार सुबह सूचना प्राप्त करें।',
      enableAlertBtn: 'सोमवार अलर्ट चालू करें',
      alertEnabledBadge: 'सोमवार 7 बजे अलर्ट सक्रिय',
      alertBlockedMsg: 'ब्राउज़र सेटिंग में सूचनाएं अवरुद्ध हैं।',
      syncQueueBtn: '52-सप्ताह लेख क्लाउड में सहेजें',
      syncingQueueBtn: '52 लेख सहेजे जा रहे हैं...',
      queueSyncedMsg: 'सभी 52 साप्ताहिक लेख Firestore में सहेजे गए।',
      topicMoonTitle: 'चंद्रमा ही RAM है',
      topicMoonDesc: 'गोचर करता चंद्रमा मन की तेज़ कार्यशील स्मृति की तरह काम करता है, स्थायी भाग्य सजा नहीं है।',
      topicFirmwareTitle: '27 नक्षत्र — आपका जीवन तंत्र',
      topicFirmwareDesc: '27 नक्षत्र × 4 पद आपको सामान्य 12 राशियों से कहीं आगे 108-स्तरीय सटीकता देते हैं।',
      topicScareTitle: 'हम कभी डराते क्यों नहीं',
      topicScareDesc: 'सच्चा ज्योतिष मन का भय घटाकर शांत स्पष्टता देता है, महंगे उपायों का डर नहीं बेचता।',
      closeReaderBtn: 'साप्ताहिक मुख्य लेख पर लौटें',
    },
  },

  Hinglish: {
    nav: {
      home: 'Home',
      decode: 'Decode',
      journey: '108 Journey',
      journeyShort: '108',
      ideology: 'Ideology',
      profile: 'Profile',
    },
    langScreen: {
      badge: 'STEP 1 · APNI BHASHA CHUNO',
      title: 'Language Select Karo',
      subtitle: 'Poora NakshatraLive app, aaj ka Tara guidance aur audio voice turant tumhari selected language mein set ho jayega.',
      englishDesc: 'Pure English UI aur voice briefing',
      hindiDesc: 'Shuddh Devanagari Hindi UI aur voice',
      hinglishDesc: 'Aasaan Roman Hindi + English mix',
      continueNote: 'Tum Profile mein jaakar kabhi bhi language change kar sakte ho.',
    },
    emptyState: {
      badge: 'JANM DETAILS CHAHIYE',
      title: 'Abhi Koi Data Nahi Hai',
      subtitle: 'Abhi koi data nahi hai, apni details dalo. Apna real 27-Nakshatra blueprint nikalne ke liye Naam, Janm Tithi, Exact Janm Samay aur Janm Sheher bharo.',
      ctaButton: 'Apna Decode Banao',
      liveMoonLabel: 'Aaj ka Live Moon (IST)',
    },
    goals: {
      Paisa: 'Paisa',
      Career: 'Career',
      Love: 'Love',
      Health: 'Health',
      Study: 'Study',
    },
    doors: {
      'Dharma Door': 'Dharma Door',
      'Artha Door': 'Artha Door',
      'Kama Door': 'Kama Door',
      'Moksha Door': 'Moksha Door',
    },
    auth: {
      tagline: '27 NAKSHATRA SYSTEM · YOUR LIFE FIRMWARE',
      heroTitlePrefix: 'Mera Aaj Ka',
      heroTitleAccent: 'Decode',
      heroDesc: 'Live Moon transit, Tara Bala decision clarity, aur 108 Beads daily streak — tumhare account mein har device par synced.',
      secureAccess: 'SECURE ACCESS',
      chooseAccount: 'Apna Firmware Account Chuno',
      emailSignInTitle: 'Email se Sign In Karo',
      createAccountTitle: 'Naya Account Banao',
      resetPasswordTitle: 'Password Reset Karo',
      continueGoogle: 'Continue with Google',
      continueEmail: 'Continue with Email',
      orTry: 'YA TURANT TRY KARO',
      continueGuest: 'Continue as Guest (Local Save)',
      syncNote: 'Google ya Email se login karne par tumhara birth profile aur 108 Beads streak cloud mein safely save rehta hai.',
      yourName: 'Tumhara Naam',
      namePlaceholder: 'Apna poora naam likho',
      emailAddress: 'Email Address',
      password: 'Password',
      forgotPassword: 'Password Bhool Gaye?',
      passwordPlaceholder: 'Kam se kam 6 characters',
      pleaseWait: 'Thoda ruko...',
      sendResetLink: 'Reset Link Bhejo',
      createAccountBtn: 'Account Banao',
      signInBtn: 'Sign In Karo',
      backToOptions: '← Wapas Options par Jao',
      newUserPrompt: 'Naye user ho? Account Banao',
      existingUserPrompt: 'Pehle se account hai? Sign In Karo',
      resetSentInfo: 'Password reset link tumhare email par bhej diya gaya hai. Inbox aur Spam check karo.',
      errPopupClosed: 'Google sign-in popup band ho gaya. Dobara try karo.',
      errOpNotAllowed: 'Email/Password login abhi enabled nahi hai. Google se sign in karo.',
      errInvalidCred: 'Email ya password match nahi hua. Dobara check karo.',
      errEmailInUse: 'Ye email pehle se registered hai. Sign In par switch karo.',
      errWeakPass: 'Password kam se kam 6 characters ka rakho.',
      errInvalidEmail: 'Sahi email address enter karo.',
      errGeneric: 'Login mein dikkat aayi. Kripya dobara try karo.',
    },
    home: {
      welcomeBack: 'Welcome Back',
      liveTelemetry: 'LIVE LUNAR TELEMETRY (IST)',
      heroTitlePrefix: 'Mera Aaj Ka',
      heroTitleAccent: 'Decode',
      heroLeadStart: 'Aaj Moon',
      heroLeadMiddle: 'mein hai — tumhari',
      heroLeadEnd: 'active hai',
      viewDecodeBtn: 'Mera Decode Dekho',
      askSaathiBtn: 'Bol Ke Poochho',
      goldEnergyLabel: 'Aaj ki Gold Energy',
      janmaSectorLabel: 'Janma Sector',
      padaLabel: 'Pada',
      aksharLabel: 'Naam Akshar',
      editBirthDetails: 'Birth Details Badlo',
      setBirthDetails: 'Birth Details Bharo →',
      liveMoonTag: 'Live Moon',
      myJanmaTag: 'Mera Janma',
      siderealUnit: 'Sidereal',
      liveMoonCardTitle: 'Live Moon',
      liveBadge: 'LIVE',
      lordLabel: 'Lord',
      moonPhaseLabel: 'Moon Phase',
      illuminationLabel: 'Illumination',
      mySectorCardTitle: 'Mera Sector',
      planetLabel: 'Planet',
      elementLabel: 'Element',
      ganaLabel: 'Gana',
      todaysDecodeCardTitle: 'Aaj ka Decode',
      beadPrefix: 'Bead',
      playingStatus: 'Chal raha hai...',
      preparingVoice: 'Awaaz taiyaar ho rahi hai...',
      offlineClearVoice: 'Offline Clear Voice',
      retryVoice: 'Dobara Suno',
      femaleLabel: 'Female',
      maleLabel: 'Male',
      pauseLabel: 'Pause',
      resumeLabel: 'Resume',
      stopLabel: 'Stop',
      dailyTaraPrefix: 'Daily Tara Bala Decode:',
      tithiLabel: 'Tithi',
      yogaLabel: 'Yoga',
      karanaLabel: 'Karana',
      todaysTaraHeader: 'Aaj ki Tara',
      todaysActionHeader: 'Aaj ka 1 Action',
      focusSuffix: 'Focus',
      doThisTitle: 'Aaj Karo',
      avoidThisTitle: 'Aaj Mat Karo',
      whatsappShare: 'WhatsApp pe Bhejo',
      emailShare: 'Email pe Bhejo',
      copyLink: 'Link Copy Karo',
      copied: 'Copy Ho Gaya!',
      fullDecodeLink: 'Poora 3-Layer Decode aur Kundli',
      compatShortcutBtn: 'Compatibility Match',
      pillarsEyebrow: 'NakshatraLive Firmware Core',
      pillarsHeading: 'Precision, Voice aur Daily Execution par Aadharit',
      p1Tag: '01 · 108-SECTOR GRANULARITY',
      p1Title: '27 Nakshatras × 4 Padas',
      p1Desc: 'Broad 12-sign summary ke bajaye NakshatraLive tumhara sidereal Moon degree, Pada, Naam Akshar aur daily Tara Bala nikalta hai.',
      p2Tag: '02 · 112 DOORS HABIT LOOP',
      p2Title: '2-Minute Daily Beads',
      p2Desc: 'Dharma, Artha, Kama aur Moksha doors ke through har din ek focused 2-minute bead practice complete karo.',
      p3Tag: '03 · VOICE-FIRST CLARITY',
      p3Title: 'Hindi, Hinglish aur English Audio',
      p3Desc: 'Apni daily Tara briefing, bead practice aur compatibility decode hands-free suno.',
      tapToExpand: 'Deeper telemetry & transit notes ke liye tap karo',
      tapToCollapse: 'Telemetry band karo',
      calculatedByLahiri: 'Lahiri Ayanamsa se Calculated',
      sunriseLabel: 'Sunrise',
      sunsetLabel: 'Sunset',
      lagnaLabel: 'Lagna',
      jdLabel: 'Julian Day',
      tropicalMoonLabel: 'Tropical Moon',
      ayanamsaValueLabel: 'Lahiri Ayanamsa',
      taraFormulaLabel: 'Tara Distance',
      transitNoteLabel: 'Live Transit Note',
      goldEnergyScoreLabel: 'Gold Energy',
      downloadKundliPdfBtn: 'Poora PDF Download Karo',
    },
    decode: {
      eyebrow: 'Personal Firmware Blueprint',
      titleSuffix: ' ka 27-Nakshatra Decode',
      listenDecode: 'Apna Decode Suno',
      pauseDecode: 'Decode Audio Roko',
      generatingVoice: 'Awaaz taiyaar ho rahi hai...',
      subPersonal: 'Personal Decode',
      subChart: 'Kundli Chart',
      subMatch: 'Compatibility Match',
      subDirectory: '27 Nakshatras',
      janmaLabel: 'Janma Nakshatra',
      naamAksharTitle: 'Tumhara Naam Akshar',
      degreeSpan: 'Degree Span',
      rulingPlanet: 'Ruling Planet',
      element: 'Element',
      quality: 'Quality',
      gana: 'Gana',
      symbol: 'Symbol',
      deity: 'Deity',
      layer1Title: 'Layer 1 · Moon Nakshatra (Mann)',
      layer1Desc: 'Tumhara emotional operating system, subconscious instincts aur daily Tara Bala anchor.',
      layer2Title: 'Layer 2 · Lagna Nakshatra (Life Path)',
      layer2Desc: 'Ascendant — duniya tumhe kaise dekhti hai aur career trajectory kaisi chalti hai.',
      layer3Title: 'Layer 3 · Sun Nakshatra (Atma)',
      layer3Desc: 'Solar core — tumhari willpower, authority aur long-term dharma direction.',
      todaysLiveTara: 'Aaj ki Live Tara',
      lagnaKundliTitle: 'North Indian Lagna Kundli',
      ayanamsaLabel: 'Ayanamsa',
      legendLagna: 'Lagna',
      legendJanmaMoon: 'Janma Moon',
      legendNatalSun: 'Natal Sun',
      legendLiveMoon: 'Live Moon',
      coordsTitle: '3-Layer Firmware Coordinates',
      editBirthBtn: 'Birth Data Badlo',
      colLayer: 'Layer',
      colNakshatra: 'Nakshatra',
      colPada: 'Pada',
      colRashi: 'Rashi',
      colDeg: 'Sidereal Deg',
      layerMoonRow: 'Moon (Mann)',
      layerLagnaRow: 'Lagna (Life Path)',
      layerSunRow: 'Sun (Atma)',
      layerLiveRow: 'Live Transit Moon',
      birthDateLabel: 'Janm Tithi',
      exactTimeLabel: 'Exact Samay',
      birthCityLabel: 'Janm Sheher',
      coordinatesLabel: 'Coordinates',
      moonRashiLabel: 'Moon Rashi',
      lagnaRashiLabel: 'Lagna',
      suryaRashiLabel: 'Surya Rashi',
      birthDetailsUsedTitle: 'Calculation ke liye Birth Details',
      compatEyebrow: 'Bidirectional Tara Bala · 3-Layer Firmware Synastry',
      compatTitle: 'Nakshatra Compatibility Engine',
      listenMatch: 'Match Decode Suno',
      pauseMatch: 'Match Audio Roko',
      secondProfileTitle: 'Doosre Person ki Birth Profile',
      secondProfileSub: 'Tumhare Janma Nakshatra ke saath bidirectional Tara aur synergy calculate karta hai.',
      resetBtn: 'Clear Karo',
      alignContext: 'Alignment Context',
      ctxRomantic: 'Romantic',
      ctxCofounder: 'Co-Founder',
      ctxFriendship: 'Friendship',
      ctxProperty: 'Property Yog',
      partnerNameLabel: 'Partner / Person ka Naam',
      partnerNamePlaceholder: 'Naam likho',
      partnerCityLabel: 'Janm Sheher',
      partnerDobLabel: 'Janm Tithi (DD / MM / YYYY)',
      partnerTimeLabel: 'Exact Janm Samay',
      enterPartnerPrompt: 'Real Nakshatra compatibility dekhne ke liye partner ka naam, Janm Tithi, Exact Samay daalo aur list se city select karo.',
      synastryChordTitle: '27-Sector Synastry Chord',
      taraHarmony: 'Tara Relationship Harmony',
      commFlow: 'Communication Flow',
      firmwareAlign: 'Mutual Life Firmware Alignment',
      bidirMatrix: 'Bidirectional Tara Matrix',
      todaysSharedWindow: 'Aaj ka Shared Window',
      todayLabel: 'Aaj',
      jointVerdict: 'Joint Timing Verdict:',
      jointGreen: 'Aaj dono ka Live Tara supportive hai — important decisions aur open conversation ke liye green signal.',
      jointCaution: 'Aaj kam se kam ek partner heavy/risk Tara mein hai — big commitments postpone karo aur listening mode rakho.',
      jointMixed: 'Mixed transit hai — routine collaboration badhiya chalegi, par arguments avoid karo.',
      sectorPrefix: 'Sector',
      fourPadaAkshar: '4 Pada Naam Akshars',
      liveTag: 'LIVE',
      youTag: 'TUM',
      useMyCityBtn: 'Mera City Lagao',
      saveMatchBtn: 'Match Save Karo',
      matchSavedBtn: 'Save Ho Gaya!',
      savedProfilesTitle: 'Saved Match Profiles',
      shareMatchBtn: 'Match Share Karo',
      copyMatchBtn: 'Report Copy Karo',
      copiedMatchBtn: 'Report Copy Hui!',
      stepCountLabel: 'Step Distance',
      wheelTapHint: 'Wheel ke kisi bhi 27 sector par tap karke dono ke liye Tara impact check karo.',
      inspectedSectorTara: 'Selected Sector Tara Impact',
      formCompleteBadge: 'Live Sync Ready',
      formProgressLabel: 'fields ready',
    },
    journey: {
      eyebrow: '108 = 27 × 4 · 112 = 108 + 4 Purushartha Doors',
      title: '112 Doors aur 108 Beads Habit Loop',
      listenBead: 'Aaj ki Bead Suno',
      pauseBead: 'Bead Audio Roko',
      todayBeadFormula: 'Aaj ka Formula',
      microPracticeLabel: '2 Min Micro-Practice',
      completeBtn: 'Aaj ki Bead Complete Karo',
      completedBtn: 'Aaj ki Bead Complete Ho Gayi',
      completedToast: 'Bead Complete! Tumhari progress aur streak update ho gayi.',
      completedCountLabel: 'Complete',
      activeStreakLabel: 'Lagatar Streak',
      daysUnit: 'Din',
      architectureTitle: '112 Doors Architecture',
      architectureDesc: '27 Nakshatras × 4 Padas = 108 Beads. Dharma (1–27), Artha (28–54), Kama (55–81) aur Moksha (82–108) ke 27-27 beads poore karo.',
      calendarTitle: '28-Day Bead Consistency Calendar',
      goldDaysUnit: 'Gold Days',
      selectedDayDetail: 'Selected Date ki Bead Details',
      statusCompleted: 'Complete',
      statusPending: 'Aaj Pending',
      statusMissed: 'Miss Hua',
      allBeadsTitle: 'Sabhi 108 Beads Checklist',
      filterAll: 'Sabhi 108',
      filterPending: 'Pending',
      filterDone: 'Complete',
      todayTag: 'AAJ',
    },
    profile: {
      cloudSynced: 'CLOUD SYNCED',
      guestMode: 'GUEST MODE (LOCAL SAVE)',
      logout: 'Logout',
      fullName: 'Poora Naam',
      namePlaceholder: 'Apna poora naam likho',
      primaryGoal: 'Main Goal',
      decodeLanguage: 'Decode Language',
      birthPlaceCity: 'Janm Sheher',
      dateOfBirth: 'Janm Tithi (DD / MM / YYYY)',
      exactBirthTime: 'Exact Janm Samay',
      dailyReminderTitle: 'Roz Subah Tara Reminder',
      dailyReminderSub: 'Tumhari active Tara ke liye subah ka browser reminder.',
      on: 'ON',
      off: 'OFF',
      audioEngineTitle: 'Audio Awaz Engine',
      audioEngineSub: 'Instant browser speech ya server Studio Neural Voice chuno.',
      studioReady: 'Studio Neural Ready',
      instantSpeech: 'Instant Browser Speech',
      webSpeechTitle: 'Instant Browser Speech (Web Speech API)',
      webSpeechDesc: 'Selected language mein 400ms calm pauses ke saath natural awaz.',
      geminiTtsTitle: 'Studio Neural Voice (Server Gemini TTS)',
      geminiTtsDesc: 'Server Secrets ke through high-quality voice synthesis.',
      inviteTitle: 'Friend ko NakshatraLive pe Invite Karo',
      inviteDesc: 'Apne doston ko unka real Janma Nakshatra aur daily Tara check karne ke liye invite karo.',
      whatsappInvite: 'WhatsApp Invite',
      emailInvite: 'Email Invite',
      launchWizard: '4-Step Wizard Kholo',
      deleteMyData: 'Mera Data Delete Karo',
      saveRecalculate: 'Save aur Recalculate Karo',
      saved: 'Save Ho Gaya!',
      cityWarningBeforeSave: 'Save karne se pehle list se apna Janm Sheher select karo.',
      reminderNotifPrompt: 'Subah ka Tara reminder paane ke liye browser notifications allow karo.',
      reminderSetPrefix: 'Reminder set hua:',
      reminderBlocked: 'Browser notifications blocked hain — site permissions mein allow karo.',
      reminderPaused: 'Daily reminder pause kar diya gaya.',
      starAnimationTitle: 'Star Animation',
      starAnimationSub: 'Moving constellations ON rakho ya static stars ke liye OFF karo.',
      lowPowerModeTitle: 'Low Power Mode',
      lowPowerModeSub: 'Battery bachane ke liye animation speed kam karta hai aur shooting star band rakhta hai.',
    },
    wizard: {
      calculatingLabel: 'Calculate Ho Raha Hai...',
      readyLabel: 'Decode Ready Hai',
      stepPrefix: 'Step',
      blueprintTitleSuffix: ' ka Nakshatra Blueprint',
      personalizeTitle: 'Apna Life Firmware Set Karo',
      calculatingTitle: 'Tumhara Nakshatra Calculate Ho Raha Hai...',
      calculatingSub: 'Lahiri Ayanamsa · Sidereal Moon · Pada · Tara Bala lag raha hai',
      openDashboard: 'Mera NakshatraLive Dashboard Kholo',
      yourNameLabel: 'Poora Naam',
      yourNamePlaceholder: 'Apna poora naam likho',
      preferredLangLabel: 'Preferred Language',
      dobTitle: 'Janm Tithi (DD / MM / YYYY)',
      dayLabel: 'Din',
      monthLabel: 'Mahina',
      yearLabel: 'Saal',
      timeTitle: 'Exact Janm Samay (HH : MM + AM/PM)',
      timeWarning: 'Hospital ya birth certificate wala exact time daalo — 15 min galat hone se Nakshatra ya Pada badal sakta hai.',
      cityLabel: 'Janm Sheher / City',
      selectGoalLabel: '1 Main Goal Chuno',
      cancel: 'Cancel',
      back: 'Peeche',
      nextStep: 'Agla Step',
      buildDecode: 'Apna Decode Banao',
      enterRequiredWarning: 'Kripya sahi Naam, Janm Tithi, Janm Samay daalo aur list se Janm Sheher select karo.',
      deleteModalTitle: 'Mera Data Delete Karo?',
      deleteModalDesc: 'Isse tumhara birth profile, 108 Beads streak aur cloud progress permanently delete ho jayega aur tum logout ho jaoge.',
      deleting: 'Delete ho raha hai...',
      yesDelete: 'Haan, Permanently Delete Karo',
    },
    misc: {
      alertsTitle: 'Aaj ke Firmware Alerts',
      beadCompletedAlert: 'Aaj ki Bead complete ho chuki hai!',
      beadPendingAlert: '2 minute nikaal kar aaj ki Bead complete karo.',
      dailyReminderLabel: 'Daily Reminder',
      settingsLink: 'Settings →',
      dataSourcePrefix: 'Lahiri Ayanamsa • Real Moon Position • IST se Calculated',
      updatedLabel: 'Updated',
      footerTagline: 'Original Astronomical System',
      contactLabel: 'Contact',
      initializing: 'NakshatraLive Shuru Ho Raha Hai...',
      calculating: 'Calculate Ho Raha Hai...',
      recoveryTitle: 'NakshatraLive Recovery',
      recoveryDesc: 'App mein temporary dikkat aayi. Tumhara saved data safe hai.',
      resumeApp: 'Resume Karo',
    },
    billing: {
      plansEyebrow: 'KUNDLI PDF & PRO PLANS',
      plansHeading: 'Apni Poori NakshatraLive Report Unlock Karo',
      plansSubtitle: 'Printable Unicode Kundli PDF, 1,300+ word Full Life Summary, aur real 30-day & 365-day Tara forecast calendars download karo.',
      bestValueBadge: 'BEST VALUE · MOST POPULAR',
      currentPlanBadge: 'CURRENT PLAN',
      activePlanLabel: 'Subscription Status',
      expiresOnLabel: 'Expiry Date',
      noExpiryLabel: 'Active',
      pdfReportsTitle: 'Downloadable PDF Reports',
      pdfReportsSub: 'Tumhare exact Janma Nakshatra, Lagna, Sun aur Lahiri Ayanamsa ke hisaab se calculated.',
      reportKundliTitle: 'Full Nakshatra Kundli & Life Summary PDF',
      reportKundliDesc: 'Birth details table, Lahiri Ayanamsa table, 8-section deep Life Summary (1,300+ words) aur 108 Beads log.',
      report30Title: '30-Day Day-Wise Forecast PDF',
      report30Desc: 'Agle 30 dino ka real Moon Nakshatra, Tara Bala, Gold Energy % aur har din ka 1 clear action.',
      report365Title: '365-Day Full Year Forecast PDF',
      report365Desc: 'Poore 365 dino ka real astronomy Tara calendar aur daily Gold Energy score.',
      reportYearlyTitle: '12-Month Yearly Strategy PDF',
      reportYearlyDesc: 'Har mahine ki best Sampat/Atimitra dates, careful dates aur average Gold Energy breakdown.',
      downloadPdfBtn: 'PDF Download Karo',
      downloadingPdfBtn: 'PDF Ban Raha Hai...',
      alreadyDownloadedBadge: 'Already Downloaded (1/1 Used)',
      upgradeToUnlockBtn: 'Plan se Unlock Karo',
      lockedBadge: 'PAID PDF',
      unlockedBadge: 'UNLOCKED',
      paywallTitle: 'Ye PDF Paid Hai',
      paywallSubtitle: 'Instant verified PDF download aur Email/WhatsApp link unlock karne ke liye neeche se apna plan chuno.',
      paywallCta: 'Pay karke Download Karo',
      checkoutTitle: 'Secure PayU Payment Karo',
      checkoutSub: 'Instant unlock tumhare account mein save hoga. Test Mode mein UPI, Card aur NetBanking chalega.',
      selectPayMethod: 'PayU Payment Method Chuno',
      methodPayuUpi: 'UPI (GPay / PhonePe / ID)',
      methodPayuCard: 'Credit / Debit Card',
      methodPayuNb: 'NetBanking',
      payuGatewayBtn: 'PayU Payment Link se Pay Karo',
      payuTestBadge: 'PAYU TEST MODE',
      payuVpaLabel: 'Test UPI ID / VPA',
      payuCardLabel: 'PayU Test Card (Autofilled)',
      payuBankLabel: 'Test Bank Chuno',
      payuTestHint: 'Apne account ke liye bane PayU Sandbox Payment Link se secure payment karo.',
      confirmPaySuccessBtn: 'PayU Payment Complete Karo',
      simulateFailBtn: 'Payment Fail Test Karo',
      paymentProcessing: 'Payment verify ho raha hai aur plan activate ho raha hai...',
      paymentFailedMsg: 'Payment fail hua, dobara try karo. Tumhara plan change nahi hua hai.',
      paymentSuccessTitle: 'Payment Confirm Ho Gaya!',
      paymentSuccessDesc: 'Ab PDF Download Karo — tumhara plan activate ho chuka hai aur account mein save ho gaya hai.',
      downloadNowBtn: 'Ab PDF Download Karo',
      emailPdfLinkBtn: 'Email pe Link Bhejo',
      whatsappPdfLinkBtn: 'WhatsApp pe Bhejo',
      retryPayBtn: 'Dobara Payment Karo',
      closeBtn: 'Band Karo',
      wordCountNote: '1,300+ words · Full Unicode Hindi & Hinglish PDF',
      oneTimeExhaustedMsg: 'Tumhara 1-time Kundli PDF download use ho chuka hai. Unlimited PDFs ke liye Monthly ya Yearly Pro lo.',
      signInRequiredForBilling: 'Verified cloud PDF downloads aur subscription save karne ke liye Google ya Email se sign in karo.',
      useTestCardTitle: 'Use Test Card',
      useTestCardBtn: 'Use Test Card',
      testCardCopiedMsg: 'Test card copy ho gaya! PayU Payment Link page pe yahi details daalo.',
      copyLabel: 'Copy',
      copiedLabel: 'Copied',
      verifyReturnBtn: 'Payment Link Status Verify Karo',
      waitingPayuReturn: 'PayU Payment Link pe payment poora karo — OAuth status verify apne aap chalega.',
      verifyFailedPrefix: 'PayU Verify Failed',
      hashVerifyNote: 'Plan aur PDF sirf PayU Payment Links Verify API se status success confirm hone ke baad hi unlock honge.',
      paymentRequiredMsg: 'Payment Required — Kundli PDF download karne ke liye pehle PayU payment poora karo.',
      namePopupTitle: 'Apna Poora Naam likho',
      namePopupDesc: 'Tumhari Personal Nakshatra Kundli PDF ke Page 1 aur har page ke footer mein tumhara poora naam print hoga.',
      nameInputLabel: 'Poora Naam (PDF Kundli ke liye)',
      nameInputPlaceholder: 'Apna poora naam likho',
      saveAndDownloadBtn: 'Naam Save Karo & PDF Download Karo',
      nameValidationErr: 'PDF banane se pehle kripya apna sahi poora naam likho.',
    },
    ideology: {
      pageTitle: 'Hamari Ideology Jaano',
      featuredTopics: 'Featured Topics',
      newThisWeekBadge: '★ NEW THIS WEEK',
      readBtn: 'Padho',
      readingBtn: 'Padh Rahe Hain',
      weekLabelPrefix: 'Week',
      refreshesMondayNote: 'Har Monday subah 7:00 AM IST ko khud update hota hai',
      publishedLabel: 'Published',
      wordsLabel: 'words',
      comingSoonTitle: 'Coming Soon',
      comingSoonDesc: 'Is hafte ka ye article agle Monday subah 7:00 AM IST release queue mein scheduled hai. Active article padhne ke liye neeche click karo.',
      checkCurrentWeekBtn: 'Is Hafte ka Article Kholo',
      likeBtn: 'Like',
      likedBtn: 'Liked',
      saveBtn: 'Save',
      savedBtn: 'Saved',
      shareBtn: 'Share Link',
      shareWhatsappBtn: 'WhatsApp',
      copiedLinkToast: 'Article link copy ho gaya!',
      connectionMissingBirth: 'Apne Janma Nakshatra se personal connection dekhne ke liye Janm Tithi, Exact Samay aur Sheher enter karo.',
      connectionCtaBtn: 'Apna Decode Banao',
      tabThisWeek: 'Weekly Reader',
      tabSaved: 'Saved Articles',
      tabArchive: '52-Week Queue',
      savedEmptyTitle: 'Abhi Koi Article Saved Nahi Hai',
      savedEmptyDesc: 'Apni personal library mein save karne ke liye kisi bhi article par Save dabao.',
      mondayAlertTitle: 'Monday 7:00 AM Weekly Push Alert',
      mondayAlertSub: 'Naya Ideology article aate hi har Monday subah notification paao.',
      enableAlertBtn: 'Monday Alert On Karo',
      alertEnabledBadge: 'Monday 7 AM Alert Active',
      alertBlockedMsg: 'Browser settings mein notifications blocked hain.',
      syncQueueBtn: '52-Week Queue Firestore mein Save Karo',
      syncingQueueBtn: '52 Articles Sync Ho Rahe Hain...',
      queueSyncedMsg: '52-week ideology queue Firestore mein sync ho gayi.',
      topicMoonTitle: 'Moon is RAM',
      topicMoonDesc: 'Aaj ka transit Moon aapke mind ki fast working memory ki tarah kaam karta hai, koi fixed saza nahi.',
      topicFirmwareTitle: '27 Nakshatra - Your Life Firmware',
      topicFirmwareDesc: '27 Nakshatra × 4 Padas aapko general 12 signs se kahin behtar 108-sector clarity dete hain.',
      topicScareTitle: 'Why We Never Scare You',
      topicScareDesc: 'Asli timing gyan dar kam karke calm clarity deta hai — mehenge upaay ya panic kabhi nahi bechta.',
      closeReaderBtn: 'Weekly Spotlight par Wapas Jao',
    },
  },
};
