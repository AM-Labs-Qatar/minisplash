import type { AppLocale } from './config';

type Messages = {
  languageSwitcher: {
    label: string;
    en: string;
    ar: string;
  };
  a11y: {
    skip: string;
    homeAria: string;
    mainMenu: string;
  };
  nav: {
    packages: string;
    how: string;
    planParty: string;
  };
  footer: {
    tagline: string;
    policiesAria: string;
    policyLink: string;
    contactHeading: string;
  };
  home: {
    kicker: string;
    headlineLead: string;
    headlineEm: string;
    sub: string;
    checkAvailability: string;
    viewPackages: string;
    ribbonAges: string;
    ribbonSetup: string;
    ribbonHours: string;
    ribbonSupervisor: string;
    howHeading: string;
    stepChooseDate: string;
    stepPickPackage: string;
    stepBookParty: string;
    packagesHeading: string;
    packagesUnavailable: string;
    insuranceNote: string;
    regularPriceAria: string;
  };
  hero: {
    previous: string;
    next: string;
    pause: string;
    play: string;
    makeSplash: string;
    splashNotice: string;
  };
  policy: {
    back: string;
    title: string;
    privacyHeading: string;
    privacyBody: string;
    customerHeading: string;
  };
  landing: {
    customPackage: string;
    packageN: string;
    viewBook: string;
    buildParty: string;
    fromPrice: string;
  };
  quote: {
    insurance: string;
    discount: string;
    service: string;
    games: string;
    addons: string;
    booking: string;
    deliveryTo: string;
  };
  wizard: {
    steps: { date: string; items: string; addons: string; details: string; checkout: string };
    headings: { date: string; items: string; addons: string; details: string; checkout: string };
    actions: { date: string; items: string; addons: string; details: string; checkout: string };
    compactContinue: string;
    compactReview: string;
    compactPay: string;
    back: string;
    bookingSteps: string;
    progress: string;
    pickDate: string;
    swapChoice: string;
    requiredHint: string;
    placeCentre: string;
    changeDate: string;
    noPackages: string;
    working: string;
    allPackages: string;
    previousMonth: string;
    nextMonth: string;
    choosePackage: string;
    unavailableDate: string;
    ages: string;
    included: string;
    inPackage: string;
    recommendedAddons: string;
    noneAvailable: string;
    addedToParty: string;
    gamesBundle: string;
    addGames: string;
    gamesShort: string;
    gamesName: string;
    extraChairs: string;
    chairs: string;
    selectQuantity: string;
    none: string;
    moreAddons: string;
    pickExact: string;
    pickOptional: string;
    pickRange: string;
    pickAtLeast: string;
    addToParty: string;
    addToBooking: string;
    remove: string;
    removeNamed: string;
    fewer: string;
    more: string;
    fewerHours: string;
    moreHours: string;
    customerDetails: string;
    fullName: string;
    phone: string;
    phonePlaceholder: string;
    emailOptional: string;
    deliveryDetails: string;
    deliveryFee: string;
    deliveryFeeOutside: string;
    zoneDelivery: string;
    deliveryArea: string;
    searchOrChoose: string;
    deliveryAddress: string;
    addressPlateHint: string;
    partyNotes: string;
    deliveryDate: string;
    optionalAddons: string;
    customerDelivery: string;
    reviewName: string;
    reviewPhone: string;
    reviewAddressLabel: string;
    reviewAddress: string;
    termsBefore: string;
    termsLink: string;
    termsAfter: string;
    estimatedTotal: string;
    insuranceReturned: string;
    gatewaySecure: string;
    gatewayCard: string;
    payTitle: string;
    amountDue: string;
    cardPayment: string;
    invoiceOnSuccess: string;
    payAmount: string;
    backToCheckout: string;
    gatewayNote: string;
    buildYourOwn: string;
    insurancePlus: string;
    offerPrice: string;
    availability: { past: string; closed: string; available: string; unavailable: string };
    pin: {
      legend: string;
      loading: string;
      finding: string;
      hide: string;
      change: string;
      drop: string;
      mapAria: string;
      outsideQatarClick: string;
      mapFailed: string;
      locationPlace: string;
      outsideQatar: string;
      pinDropped: string;
      locationDrop: string;
      saved: string;
      invalidPin: string;
      tapToDrop: string;
    };
    errors: {
      enterName: string;
      enterPhone: string;
      enterEmail: string;
      selectArea: string;
      enterBuilding: string;
      enterZone: string;
      enterStreet: string;
      enterPin: string;
      fixHighlighted: string;
      acceptPolicy: string;
      paymentFailed: string;
      chooseDate: string;
      reviewOptions: string;
      chooseExactly: string;
      chooseAtLeast: string;
      chooseUpTo: string;
      chairRange: string;
      packageUnavailable: string;
      itemsUnavailable: string;
      stockShort: string;
      listedSeating: string;
      addonGone: string;
      reviewQuantity: string;
      seatingUnavailable: string;
      chairStock: string;
      invalidRequest: string;
      datePackageGone: string;
      totalChanged: string;
      databaseBusy: string;
    };
  };
  dateEntry: {
    seePackages: string;
    packagesFor: string;
  };
  done: {
    unavailableTitle: string;
    unavailableBody: string;
    demoPaid: string;
    bookingReceived: string;
    paymentReceived: string;
    demoConfirmed: string;
    bookingConfirmed: string;
    reference: string;
    paymentLabel: string;
    confirmedBody: string;
    receivedTail: string;
    payment: {
      awaiting: string;
      pending: string;
      unpaid: string;
      simulated: string;
      card: string;
      settled: string;
      voided: string;
      refundDue: string;
      overdue: string;
      partPaid: string;
    };
    invoice: {
      title: string;
      save: string;
      share: string;
      loadFailed: string;
      tryAgain: string;
      preparing: string;
      shareFallback: string;
      shareFailed: string;
      shareTitle: string;
    };
  };
  select: {
    choose: string;
    close: string;
    searchAreas: string;
    searchLabel: string;
    noMatch: string;
  };
};

const en = {
  languageSwitcher: {
    label: 'Language',
    en: 'EN',
    ar: 'عربي',
  },
  a11y: {
    skip: 'Skip to content',
    homeAria: 'Mini Splash home',
    mainMenu: 'Main menu',
  },
  nav: {
    packages: 'Packages',
    how: 'How it works',
    planParty: 'Plan a party',
  },
  footer: {
    tagline: 'Big fun for little people, Qatar',
    policiesAria: 'Policies',
    policyLink: 'Privacy & customer policy',
    contactHeading: 'Contact us',
  },
  home: {
    kicker: 'KIDS’ PARTIES IN QATAR',
    headlineLead: 'Make a ',
    headlineEm: 'splash',
    sub: 'Inflatables, sprinklers and games. We bring the setup to you.',
    checkAvailability: 'Check availability',
    viewPackages: 'View packages',
    ribbonAges: 'Ages vary by package',
    ribbonSetup: 'Setup included',
    ribbonHours: '3 pm to midnight',
    ribbonSupervisor: 'Female supervisor',
    howHeading: 'Your party, in three steps',
    stepChooseDate: 'Choose a date',
    stepPickPackage: 'Pick a package',
    stepBookParty: 'Book your party',
    packagesHeading: 'Party packages',
    packagesUnavailable: 'Packages are temporarily unavailable.',
    insuranceNote: '+ {amount} refundable insurance',
    regularPriceAria: 'Regular price {price}',
  },
  hero: {
    previous: 'Previous product',
    next: 'Next product',
    pause: 'Pause slideshow',
    play: 'Play slideshow',
    makeSplash: 'Make a splash',
    splashNotice: 'Make a splash!',
  },
  policy: {
    back: 'Back to Mini Splash',
    title: 'Privacy & customer policy',
    privacyHeading: 'Privacy',
    privacyBody: 'Mini Splash uses your contact details, delivery address and pin to process your booking and arrange delivery. Opening the map loads tiles from OpenStreetMap. Card payments create an invoice on Mini Splash’s ledger.',
    customerHeading: 'Customer policy',
  },
  landing: {
    customPackage: 'Custom package',
    packageN: 'Package {n}',
    viewBook: 'View & book',
    buildParty: 'Build my party',
    fromPrice: 'From {amount}',
  },
  quote: {
    insurance: 'Refundable insurance',
    discount: 'Package discount',
    service: 'Service and staff',
    games: 'Games bundle',
    addons: 'Add-ons',
    booking: 'Booking',
    deliveryTo: 'Delivery to {area}',
  },
  wizard: {
    steps: { date: 'Date', items: 'Package', addons: 'Add-ons', details: 'Details', checkout: 'Checkout' },
    headings: {
      date: 'Choose a date',
      items: 'Choose your items',
      addons: 'Add-ons',
      details: 'Party details',
      checkout: 'Review booking',
    },
    actions: {
      date: 'Continue to items',
      items: 'Continue to add-ons',
      addons: 'Continue to details',
      details: 'Review booking',
      checkout: 'Pay now',
    },
    compactContinue: 'Continue',
    compactReview: 'Review',
    compactPay: 'Pay now',
    back: 'Back',
    bookingSteps: 'Booking steps',
    allPackages: 'All packages',
    previousMonth: 'Previous month',
    nextMonth: 'Next month',
    choosePackage: 'Choose a package',
    unavailableDate: 'Unavailable on this date',
    ages: 'Ages {age}',
    included: 'Included with your package',
    inPackage: 'In this package',
    recommendedAddons: 'Recommended add-ons',
    noneAvailable: 'No additional items are available for this date.',
    addedToParty: 'Added to your party',
    gamesBundle: 'Games bundle, {price}',
    addGames: 'Add the games bundle',
    gamesShort: 'Fewer than five games available on this date',
    gamesName: 'Games',
    extraChairs: 'Extra chairs, {price} each',
    chairs: 'Chairs',
    selectQuantity: 'Select a quantity',
    none: 'None',
    moreAddons: 'More add-ons ({count})',
    pickExact: 'Pick {count}',
    pickOptional: 'Optional, pick up to {count}',
    pickRange: 'Pick {min}–{max}',
    pickAtLeast: 'Pick at least {count}',
    addToParty: 'Add to party',
    addToBooking: 'Add to booking',
    remove: 'Remove',
    removeNamed: 'Remove {name}',
    fewer: 'Fewer',
    more: 'More',
    fewerHours: 'Fewer hours',
    moreHours: 'More hours',
    customerDetails: 'Customer details',
    fullName: 'Full name',
    phone: 'Phone number',
    phonePlaceholder: '8-digit mobile number',
    emailOptional: 'Email (optional)',
    deliveryDetails: 'Delivery details',
    deliveryFee: 'Delivery is {amount}.',
    deliveryFeeOutside: 'Delivery is {inside}. Outside Doha is {outside}.',
    zoneDelivery: '{label} · {fee} delivery',
    deliveryArea: 'Delivery area',
    searchOrChoose: 'Search or choose an area',
    deliveryAddress: 'Delivery address',
    addressPlateHint: 'Use the numbers on your blue address plate.',
    progress: 'Step {current} of {total}',
    pickDate: 'Select an available date to continue.',
    swapChoice: 'Deselect an item to choose another.',
    requiredHint: 'All fields are required unless marked optional.',
    placeCentre: 'Set pin at map centre',
    changeDate: 'Change date',
    noPackages: 'No packages are available. Try another date.',
    working: 'Processing…',
    partyNotes: 'Party notes (optional)',
    deliveryDate: 'Delivery date',
    optionalAddons: 'Optional add-ons',
    customerDelivery: 'Customer and delivery details',
    reviewName: 'Name',
    reviewPhone: 'Phone',
    reviewAddressLabel: 'Address',
    reviewAddress: 'Building {house}, Zone {zone}, Street {street}, {area}',
    termsBefore: 'Check the following box to confirm you have read, understood and agree to the ',
    termsLink: 'customer policy',
    termsAfter: '.',
    estimatedTotal: 'Estimated total',
    insuranceReturned: 'Returned if nothing is damaged',
    gatewaySecure: 'SECURE CHECKOUT',
    gatewayCard: 'CARD',
    payTitle: 'Pay Mini Splash',
    amountDue: 'Amount due now',
    cardPayment: 'Card payment',
    invoiceOnSuccess: 'Invoice issued on success',
    payAmount: 'Pay {amount}',
    backToCheckout: 'Back to checkout',
    gatewayNote: 'Card payment creates your invoice automatically. Without Stripe keys, test mode posts the same ledger entry the webhook would.',
    buildYourOwn: 'Build your own',
    insurancePlus: '+ {amount} insurance',
    offerPrice: 'Offer price {price}',
    availability: { past: 'Past date', closed: 'Closed', available: 'Available', unavailable: 'Unavailable' },
    pin: {
      legend: 'Delivery pin',
      loading: 'Loading map…',
      finding: 'Finding your location…',
      hide: 'Hide map',
      change: 'Change delivery pin',
      drop: 'Drop a delivery pin',
      mapAria: 'Map to drop your delivery pin',
      outsideQatarClick: 'Choose a delivery point in Qatar.',
      mapFailed: 'Map unavailable. Close and reopen the map to try again.',
      locationPlace: 'Location unavailable. Tap the map to place your pin.',
      outsideQatar: 'Your location is outside Qatar. Tap the map to drop your delivery pin.',
      pinDropped: 'Pin dropped at your location. Tap the map to adjust it.',
      locationDrop: 'Location unavailable. Tap the map to drop your delivery pin.',
      saved: 'Delivery pin saved.',
      invalidPin: 'Drop a pin on the map for your Qatar delivery point.',
      tapToDrop: 'Tap the map to drop a pin where the party will take place.',
    },
    errors: {
      enterName: 'Enter your full name.',
      enterPhone: 'Enter a valid 8-digit Qatar mobile number.',
      enterEmail: 'Enter a valid email address.',
      selectArea: 'Select a delivery area.',
      enterBuilding: 'Enter the building number.',
      enterZone: 'Enter the zone number.',
      enterStreet: 'Enter the street number.',
      enterPin: 'Drop a delivery pin on the map in Qatar.',
      fixHighlighted: 'Please fix the highlighted fields.',
      acceptPolicy: 'Accept the customer policy to continue.',
      paymentFailed: 'Payment could not be completed. Try again.',
      chooseDate: 'Choose another available date.',
      reviewOptions: 'Review the available options for {name}.',
      chooseExactly: 'Choose exactly {count} for {name}.',
      chooseAtLeast: 'Choose at least {count} for {name}.',
      chooseUpTo: 'Choose up to {count} for {name}.',
      chairRange: 'Enter between 0 and 100 extra chairs.',
      packageUnavailable: 'This package is unavailable for your date.',
      itemsUnavailable: 'Some of your items are no longer available for this date.',
      stockShort: 'Not enough stock is free for this package on your date.',
      listedSeating: 'Choose a listed seating set.',
      addonGone: '{name} is no longer available as an add-on.',
      reviewQuantity: 'Review the quantity for {name}.',
      seatingUnavailable: 'Your selected seating is unavailable for this date.',
      chairStock: 'There isn\u2019t enough stock for the selected chairs and other items on this date.',
      invalidRequest: 'Invalid booking request.',
      datePackageGone: 'That date or package is no longer available.',
      totalChanged: 'The total changed. Go back to review your booking.',
      databaseBusy: 'The database is busy. Retry this action.',
    },
  },
  dateEntry: {
    seePackages: 'See available packages',
    packagesFor: 'Packages for {date}',
  },
  done: {
    unavailableTitle: 'Booking unavailable',
    unavailableBody: 'This confirmation link is invalid or expired.',
    demoPaid: 'Demo payment successful',
    bookingReceived: 'Booking received',
    paymentReceived: 'Payment received',
    demoConfirmed: 'Demo booking confirmed',
    bookingConfirmed: 'Booking confirmed',
    reference: 'Booking reference',
    paymentLabel: 'Payment',
    confirmedBody: 'Your booking and invoice are confirmed.',
    receivedTail: 'Mini Splash has received your booking.',
    payment: {
      awaiting: 'Awaiting payment',
      pending: 'Pending',
      unpaid: 'Unpaid',
      simulated: 'Simulated',
      card: 'Card online',
      settled: 'Settled',
      voided: 'Void',
      refundDue: 'Refund due',
      overdue: 'Overdue',
      partPaid: 'Part paid',
    },
    invoice: {
      title: 'Your invoice',
      save: 'Save PDF',
      share: 'Share PDF',
      loadFailed: 'The invoice could not be loaded.',
      tryAgain: 'Try again',
      preparing: 'Preparing your PDF…',
      shareFallback: 'Save the PDF to share it from your device.',
      shareFailed: 'Sharing could not open. Save the PDF to share it from your device.',
      shareTitle: 'Mini Splash invoice {number}',
    },
  },
  select: {
    choose: 'Choose an option',
    close: 'Close options',
    searchAreas: 'Search areas',
    searchLabel: 'Search {label}',
    noMatch: 'No matching areas.',
  },
} as const satisfies Messages;

const ar = {
  languageSwitcher: {
    label: 'اللغة',
    en: 'EN',
    ar: 'عربي',
  },
  a11y: {
    skip: 'تخطي إلى المحتوى',
    homeAria: 'الصفحة الرئيسية لـ Mini Splash',
    mainMenu: 'القائمة الرئيسية',
  },
  nav: {
    packages: 'الباقات',
    how: 'كيف يعمل',
    planParty: 'خطط حفلتك',
  },
  footer: {
    tagline: 'مرح كبير للصغار في قطر',
    policiesAria: 'السياسات',
    policyLink: 'الخصوصية وسياسة العملاء',
    contactHeading: 'تواصل معنا',
  },
  home: {
    kicker: 'حفلات الأطفال في قطر',
    headlineLead: 'اصنع ',
    headlineEm: 'فرحة',
    sub: 'نفخيات ومرشّات وألعاب. نوصّل التجهيز إلى بابكم.',
    checkAvailability: 'تحقق من التوفر',
    viewPackages: 'عرض الباقات',
    ribbonAges: 'الأعمار تختلف حسب الباقة',
    ribbonSetup: 'التجهيز مشمول',
    ribbonHours: 'من 3 مساءً إلى منتصف الليل',
    ribbonSupervisor: 'مشرفة نسائية',
    howHeading: 'حفلتك في ثلاث خطوات',
    stepChooseDate: 'اختر التاريخ',
    stepPickPackage: 'اختر الباقة',
    stepBookParty: 'احجز حفلتك',
    packagesHeading: 'باقات الحفلات',
    packagesUnavailable: 'الباقات غير متاحة مؤقتاً.',
    insuranceNote: '+ {amount} تأمين مسترد',
    regularPriceAria: 'السعر العادي {price}',
  },
  hero: {
    previous: 'المنتج السابق',
    next: 'المنتج التالي',
    pause: 'إيقاف العرض',
    play: 'تشغيل العرض',
    makeSplash: 'اصنع فرحة',
    splashNotice: 'اصنع فرحة!',
  },
  policy: {
    back: 'العودة إلى Mini Splash',
    title: 'الخصوصية وسياسة العملاء',
    privacyHeading: 'الخصوصية',
    privacyBody: 'تستخدم Mini Splash بيانات التواصل وعنوان التوصيل ودبوس الموقع لمعالجة حجزك وترتيب التوصيل. فتح الخريطة يحمّل مربعاتها من OpenStreetMap. الدفع بالبطاقة ينشئ فاتورة في سجل Mini Splash.',
    customerHeading: 'سياسة العملاء',
  },
  landing: {
    customPackage: 'باقة مخصصة',
    packageN: 'الباقة {n}',
    viewBook: 'شاهد واحجز',
    buildParty: 'صمّم حفلتي',
    fromPrice: 'من {amount}',
  },
  quote: {
    insurance: 'تأمين مسترد',
    discount: 'خصم الباقة',
    service: 'الخدمة والطاقم',
    games: 'باقة الألعاب',
    addons: 'الإضافات',
    booking: 'الحجز',
    deliveryTo: 'التوصيل إلى {area}',
  },
  wizard: {
    steps: { date: 'التاريخ', items: 'الباقة', addons: 'الإضافات', details: 'البيانات', checkout: 'الدفع' },
    headings: {
      date: 'اختر التاريخ',
      items: 'اختر أغراضك',
      addons: 'الإضافات',
      details: 'تفاصيل الحفلة',
      checkout: 'راجع الحجز',
    },
    actions: {
      date: 'متابعة إلى الأغراض',
      items: 'متابعة إلى الإضافات',
      addons: 'متابعة إلى البيانات',
      details: 'راجع الحجز',
      checkout: 'ادفع الآن',
    },
    compactContinue: 'متابعة',
    compactReview: 'مراجعة',
    compactPay: 'ادفع الآن',
    back: 'رجوع',
    bookingSteps: 'خطوات الحجز',
    allPackages: 'كل الباقات',
    previousMonth: 'الشهر السابق',
    nextMonth: 'الشهر التالي',
    choosePackage: 'اختر باقة',
    unavailableDate: 'غير متاح في هذا التاريخ',
    ages: 'الأعمار {age}',
    included: 'مشمول مع باقتك',
    inPackage: 'في هذه الباقة',
    recommendedAddons: 'إضافات مقترحة',
    noneAvailable: 'لا توجد أغراض إضافية متاحة في هذا التاريخ.',
    addedToParty: 'المضاف إلى حفلتك',
    gamesBundle: 'باقة الألعاب، {price}',
    addGames: 'أضف باقة الألعاب',
    gamesShort: 'الألعاب المتاحة في هذا التاريخ أقل من خمسة',
    gamesName: 'الألعاب',
    extraChairs: 'كراسي إضافية، {price} للكرسي',
    chairs: 'كراسي',
    selectQuantity: 'اختر العدد',
    none: 'بدون',
    moreAddons: 'إضافات أخرى ({count})',
    pickExact: 'اختر {count}',
    pickOptional: 'اختياري، حتى {count}',
    pickRange: 'اختر {min}–{max}',
    pickAtLeast: 'اختر {count} على الأقل',
    addToParty: 'أضف إلى الحفلة',
    addToBooking: 'أضف إلى الحجز',
    remove: 'إزالة',
    removeNamed: 'إزالة {name}',
    fewer: 'أقل',
    more: 'أكثر',
    fewerHours: 'ساعات أقل',
    moreHours: 'ساعات أكثر',
    customerDetails: 'بيانات العميل',
    fullName: 'الاسم الكامل',
    phone: 'رقم الجوال',
    phonePlaceholder: 'رقم جوال من 8 أرقام',
    emailOptional: 'البريد الإلكتروني (اختياري)',
    deliveryDetails: 'بيانات التوصيل',
    deliveryFee: 'التوصيل {amount}.',
    deliveryFeeOutside: 'التوصيل {inside}. خارج الدوحة {outside}.',
    zoneDelivery: '{label} · توصيل {fee}',
    deliveryArea: 'منطقة التوصيل',
    searchOrChoose: 'ابحث أو اختر منطقة',
    deliveryAddress: 'عنوان التوصيل',
    addressPlateHint: 'استخدم الأرقام الموجودة على لوحة العنوان الزرقاء.',
    progress: 'الخطوة {current} من {total}',
    pickDate: 'اختر تاريخاً متاحاً للمتابعة.',
    swapChoice: 'ألغِ تحديد أحد العناصر لاختيار غيره.',
    requiredHint: 'جميع الحقول مطلوبة ما لم يُذكر أنها اختيارية.',
    placeCentre: 'تحديد الموقع في وسط الخريطة',
    changeDate: 'تغيير التاريخ',
    noPackages: 'لا توجد باقات متاحة. جرّب تاريخاً آخر.',
    working: 'جارٍ التنفيذ…',
    partyNotes: 'ملاحظات الحفلة (اختياري)',
    deliveryDate: 'تاريخ التوصيل',
    optionalAddons: 'إضافات اختيارية',
    customerDelivery: 'بيانات العميل والتوصيل',
    reviewName: 'الاسم',
    reviewPhone: 'الجوال',
    reviewAddressLabel: 'العنوان',
    reviewAddress: 'مبنى {house}، منطقة {zone}، شارع {street}، {area}',
    termsBefore: 'ضع العلامة للتأكيد أنك قرأت وفهمت ووافقت على ',
    termsLink: 'سياسة العملاء',
    termsAfter: '.',
    estimatedTotal: 'المجموع التقديري',
    insuranceReturned: 'يُرد إذا لم يتلف شيء',
    gatewaySecure: 'دفع آمن',
    gatewayCard: 'بطاقة',
    payTitle: 'ادفع لـ Mini Splash',
    amountDue: 'المبلغ المطلوب الآن',
    cardPayment: 'الدفع بالبطاقة',
    invoiceOnSuccess: 'تُصدر الفاتورة عند نجاح الدفع',
    payAmount: 'ادفع {amount}',
    backToCheckout: 'العودة إلى المراجعة',
    gatewayNote: 'الدفع بالبطاقة ينشئ فاتورتك تلقائياً. بدون مفاتيح Stripe، وضع التجربة يسجّل نفس القيد الذي يسجّله الدفع الحقيقي.',
    buildYourOwn: 'صمّم باقتك',
    insurancePlus: '+ {amount} تأمين',
    offerPrice: 'سعر العرض {price}',
    availability: { past: 'تاريخ سابق', closed: 'مغلق', available: 'متاح', unavailable: 'غير متاح' },
    pin: {
      legend: 'دبوس التوصيل',
      loading: 'جارٍ تحميل الخريطة…',
      finding: 'جارٍ تحديد موقعك…',
      hide: 'إخفاء الخريطة',
      change: 'تغيير دبوس التوصيل',
      drop: 'ضع دبوس التوصيل',
      mapAria: 'خريطة لوضع دبوس التوصيل',
      outsideQatarClick: 'اختر نقطة توصيل داخل قطر.',
      mapFailed: 'الخريطة غير متاحة. أغلقها وافتحها مرة أخرى.',
      locationPlace: 'الموقع غير متاح. اضغط على الخريطة لوضع الدبوس.',
      outsideQatar: 'موقعك خارج قطر. اضغط على الخريطة لوضع دبوس التوصيل.',
      pinDropped: 'تم وضع الدبوس على موقعك. اضغط على الخريطة لتعديله.',
      locationDrop: 'الموقع غير متاح. اضغط على الخريطة لوضع دبوس التوصيل.',
      saved: 'تم حفظ دبوس التوصيل.',
      invalidPin: 'ضع دبوساً على الخريطة لنقطة التوصيل في قطر.',
      tapToDrop: 'اضغط على الخريطة لوضع دبوس مكان الحفلة.',
    },
    errors: {
      enterName: 'أدخل اسمك الكامل.',
      enterPhone: 'أدخل رقم جوال قطري صحيح من 8 أرقام.',
      enterEmail: 'أدخل بريداً إلكترونياً صحيحاً.',
      selectArea: 'اختر منطقة التوصيل.',
      enterBuilding: 'أدخل رقم المبنى.',
      enterZone: 'أدخل رقم المنطقة.',
      enterStreet: 'أدخل رقم الشارع.',
      enterPin: 'ضع دبوس التوصيل على الخريطة داخل قطر.',
      fixHighlighted: 'صحّح الحقول المظللة.',
      acceptPolicy: 'ضع العلامة للموافقة على سياسة العملاء.',
      paymentFailed: 'تعذّر إكمال الدفع. حاول مرة أخرى.',
      chooseDate: 'اختر تاريخاً آخر متاحاً.',
      reviewOptions: 'راجع الخيارات المتاحة لـ {name}.',
      chooseExactly: 'اختر {count} بالضبط لـ {name}.',
      chooseAtLeast: 'اختر {count} على الأقل لـ {name}.',
      chooseUpTo: 'اختر حتى {count} لـ {name}.',
      chairRange: 'أدخل عدداً بين 0 و 100 للكراسي الإضافية.',
      packageUnavailable: 'هذه الباقة غير متاحة في تاريخك.',
      itemsUnavailable: 'بعض أغراضك لم تعد متاحة في هذا التاريخ.',
      stockShort: 'المخزون لا يكفي لهذه الباقة في تاريخك.',
      listedSeating: 'اختر طقم جلوس من القائمة.',
      addonGone: '{name} لم يعد متاحاً كإضافة.',
      reviewQuantity: 'راجع الكمية لـ {name}.',
      seatingUnavailable: 'الجلوس الذي اخترته غير متاح في هذا التاريخ.',
      chairStock: 'المخزون لا يكفي للكراسي والأغراض المختارة في هذا التاريخ.',
      invalidRequest: 'طلب الحجز غير صالح.',
      datePackageGone: 'هذا التاريخ أو هذه الباقة لم تعد متاحة.',
      totalChanged: 'تغيّر المجموع. ارجع لمراجعة الحجز.',
      databaseBusy: 'قاعدة البيانات مشغولة. أعد المحاولة.',
    },
  },
  dateEntry: {
    seePackages: 'شاهد الباقات المتاحة',
    packagesFor: 'الباقات لتاريخ {date}',
  },
  done: {
    unavailableTitle: 'الحجز غير متاح',
    unavailableBody: 'رابط التأكيد هذا غير صالح أو انتهت صلاحيته.',
    demoPaid: 'نجح الدفع التجريبي',
    bookingReceived: 'تم استلام الحجز',
    paymentReceived: 'تم استلام الدفع',
    demoConfirmed: 'تم تأكيد الحجز التجريبي',
    bookingConfirmed: 'تم تأكيد الحجز',
    reference: 'رقم الحجز',
    paymentLabel: 'الدفع',
    confirmedBody: 'تم تأكيد حجزك وفاتورتك.',
    receivedTail: 'استلمت Mini Splash حجزك.',
    payment: {
      awaiting: 'بانتظار الدفع',
      pending: 'قيد المعالجة',
      unpaid: 'غير مدفوع',
      simulated: 'تجريبي',
      card: 'بطاقة إلكترونية',
      settled: 'مسدّد',
      voided: 'ملغى',
      refundDue: 'مستحق الاسترداد',
      overdue: 'متأخر',
      partPaid: 'مدفوع جزئياً',
    },
    invoice: {
      title: 'فاتورتك',
      save: 'حفظ PDF',
      share: 'مشاركة PDF',
      loadFailed: 'تعذّر تحميل الفاتورة.',
      tryAgain: 'حاول مرة أخرى',
      preparing: 'جارٍ تجهيز ملف PDF…',
      shareFallback: 'احفظ ملف PDF لمشاركته من جهازك.',
      shareFailed: 'تعذّرت المشاركة. احفظ ملف PDF لمشاركته من جهازك.',
      shareTitle: 'فاتورة Mini Splash {number}',
    },
  },
  select: {
    choose: 'اختر خياراً',
    close: 'إغلاق الخيارات',
    searchAreas: 'ابحث عن منطقة',
    searchLabel: 'ابحث في {label}',
    noMatch: 'لا توجد مناطق مطابقة.',
  },
} as const satisfies Messages;

const bundles = { en, ar } satisfies Record<AppLocale, Messages>;

export function messages(locale: AppLocale): Messages {
  return bundles[locale];
}

export function t(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (token, key: string) => (
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : token
  ));
}
