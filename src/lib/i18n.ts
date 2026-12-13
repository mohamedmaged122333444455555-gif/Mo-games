import type {
  CategoryDefinition,
  DeviceCompatibility,
  GameCategory,
  GameOrientation,
  GameReportReason,
  Language,
} from '../types/game.ts';
import { GAME_CATEGORIES } from '../types/game.ts';

export const DEVELOPER_NAME_AR = 'محمد ماجد محمد فهمي';
export const DEVELOPER_NAME_EN = 'Mohamed Maged Mohamed Fahmey';

export function getCategoryLabel(
  category: GameCategory,
  lang: Language,
  categories?: readonly CategoryDefinition[]
): string {
  const list = categories && categories.length > 0 ? categories : GAME_CATEGORIES;
  const found =
    list.find((c) => c.id === category) ||
    GAME_CATEGORIES.find((c) => c.id === category);
  if (!found) return category;
  return lang === 'ar' ? found.labelAr : found.labelEn;
}

export function getOrientationLabel(orientation: GameOrientation, lang: Language): string {
  if (lang === 'ar') {
    if (orientation === 'portrait') return 'عمودي (طولي)';
    if (orientation === 'landscape') return 'أفقي (عرضي)';
    return 'تلقائي متجاوب';
  }
  if (orientation === 'portrait') return 'Portrait';
  if (orientation === 'landscape') return 'Landscape';
  return 'Responsive';
}

export function getDeviceCompatibilityLabel(
  compat: DeviceCompatibility,
  lang: Language
): string {
  if (lang === 'ar') {
    if (compat === 'mobile') return 'متوافق مع الجوال';
    if (compat === 'desktop') return 'متوافق مع الكمبيوتر';
    return 'الجوال والكمبيوتر';
  }
  if (compat === 'mobile') return 'Mobile';
  if (compat === 'desktop') return 'Desktop';
  return 'Mobile & Desktop';
}

export function formatPlayCount(count: number, lang: Language): string {
  const n = Math.max(0, Number(count) || 0);
  if (lang === 'ar') {
    if (n === 0) return '0 تشغيل';
    if (n === 1) return 'تشغيل واحد';
    if (n === 2) return 'مرتان';
    return `${n.toLocaleString('en-US')} تشغيل`;
  }
  return n === 1 ? '1 play' : `${n.toLocaleString('en-US')} plays`;
}

export function formatLikeCount(count: number, lang: Language): string {
  const n = Math.max(0, Number(count) || 0);
  if (lang === 'ar') {
    return `${n.toLocaleString('en-US')} إعجاب`;
  }
  return n === 1 ? '1 like' : `${n.toLocaleString('en-US')} likes`;
}

export function formatDislikeCount(count: number, lang: Language): string {
  const n = Math.max(0, Number(count) || 0);
  if (lang === 'ar') {
    return `${n.toLocaleString('en-US')} عدم إعجاب`;
  }
  return n === 1 ? '1 dislike' : `${n.toLocaleString('en-US')} dislikes`;
}

export function getReportReasonLabel(reason: GameReportReason, lang: Language): string {
  if (lang === 'ar') {
    if (reason === 'not_loading') return 'اللعبة لا تعمل أو لا تفتح';
    if (reason === 'controls_broken') return 'أزرار التحكم لا تعمل';
    if (reason === 'lag_performance') return 'بطء أو تقطيع أثناء اللعب';
    if (reason === 'inappropriate') return 'محتوى غير مناسب';
    return 'مشكلة أخرى';
  }
  if (reason === 'not_loading') return 'Game fails to load or start';
  if (reason === 'controls_broken') return 'Controls not working';
  if (reason === 'lag_performance') return 'Lag or poor performance';
  if (reason === 'inappropriate') return 'Inappropriate content';
  return 'Other issue';
}

export function formatBytes(bytes: number, lang: Language): string {
  if (!bytes || bytes <= 0) return lang === 'ar' ? '0 بايت' : '0 B';
  const units = lang === 'ar' ? ['بايت', 'ك.ب', 'م.ب', 'ج.ب'] : ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, idx);
  return `${value >= 10 ? Math.round(value) : value.toFixed(1)} ${units[idx]}`;
}

export function formatShortDate(iso: string, lang: Language): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export const UI_COPY = {
  ar: {
    brand: 'MO GAMES',
    navHome: 'الرئيسية',
    navRecent: 'المضافة حديثًا',
    navPopular: 'الأكثر لعبًا',
    navCategories: 'التصنيفات',
    navAdmin: 'لوحة الإدارة',
    navTelegram: 'تيليجرام',
    navSupport: 'دعم المطور',
    navSuggested: 'ألعاب مقترحة',
    switchLang: 'EN',
    switchLangLabel: 'Switch to English',
    heroTitle: 'ألعاب MO GAMES',
    heroSubtitle:
      'منصة سريعة ومتوافقة مع الهاتف والكمبيوتر لتشغيل ألعاب الويب مباشرة في المتصفح.',
    heroExploreBtn: 'تصفح الألعاب',
    heroAdminBtn: 'إدارة الألعاب',
    availableGamesLabel: 'لعبة متاحة',
    searchPlaceholder: 'ابحث عن لعبة بالاسم أو الوصف...',
    searchAria: 'ابحث عن لعبة',
    clearSearch: 'مسح البحث',
    allCategories: 'الكل',
    deviceFilterLabel: 'توافق الجهاز',
    deviceAll: 'كل الأجهزة',
    deviceMobile: 'للجوال',
    deviceDesktop: 'للكمبيوتر',
    deviceAlgorithmMobileNote: 'مُحسّنة لخوارزمية الجوال',
    deviceAlgorithmDesktopNote: 'مُحسّنة لخوارزمية الكمبيوتر',
    // Player Google Progress Sync
    playerSaveProgressTitle: 'احفظ ألعابك المفضلة وسجل لعبك عبر Google',
    playerSaveProgressBtn: 'حفظ التقدم عبر Google',
    playerSyncActive: 'مزامنة التقدم السحابية مفعلة',
    playerSignOutBtn: 'تسجيل خروج اللاعب',
    // Recently Played & Likes & Sorting Algorithms
    recentlyPlayedTitle: 'ألعاب لعبتها مؤخرًا',
    playedTimesLabel: 'مرات لعبك',
    suggestedTitle: 'ألعاب مقترحة',
    recentlyAddedTitle: 'الألعاب المضافة حديثًا',
    mostPlayedTitle: 'الألعاب الأكثر لعبًا',
    catalogTitle: 'مكتبة الألعاب الذكية',
    likeBtn: 'إعجاب',
    likedBtn: 'تم الإعجاب',
    dislikeBtn: 'عدم إعجاب',
    dislikedBtn: 'تم عدم الإعجاب',
    reportIssueBtn: 'إبلاغ عن مشكلة',
    reportModalTitle: 'الإبلاغ عن مشكلة في اللعبة',
    reportReasonLabel: 'سبب البلاغ',
    reportDetailsLabel: 'وصف المشكلة (اختياري)',
    reportDetailsPlaceholder: 'اكتب تفاصيل المشكلة التي واجهتك...',
    reportSubmitBtn: 'إرسال البلاغ',
    reportSubmittingBtn: 'جارٍ الإرسال...',
    reportSuccessMsg: 'تم إرسال البلاغ لإدارة المنصة بنجاح.',
    sortLabel: 'خوارزمية العرض',
    sortSmart: 'مقترحة لك',
    sortPopular: 'الأكثر شهرة',
    sortMostLiked: 'الأكثر إعجابًا',
    sortRecent: 'المضافة حديثًا',
    sortManual: 'الترتيب المخصص',
    playNow: 'تشغيل اللعبة',
    noGamesTitle: 'لا توجد ألعاب منشورة حاليًا',
    noGamesDesc:
      'يمكن لمسؤول المنصة الدخول إلى لوحة الإدارة لرفع صورة الغلاف وملف اللعبة بصيغة ZIP ونشرها فورًا للزوار.',
    noSearchResultsTitle: 'لم يتم العثور على ألعاب مطابقة',
    noSearchResultsDesc: 'جرّب البحث بكلمة أخرى أو اختر تصنيفًا أو جهازًا مختلفًا.',
    resetFilters: 'إظهار جميع الألعاب',
    goToAdmin: 'الذهاب إلى لوحة الإدارة',
    developerCredit: `تطوير: ${DEVELOPER_NAME_AR}`,
    footerCopy: `MO GAMES — تطوير: ${DEVELOPER_NAME_AR}`,
    playerBackHome: 'العودة إلى الرئيسية',
    playerRestart: 'إعادة تشغيل اللعبة',
    playerFullscreen: 'ملء الشاشة',
    playerExitFullscreen: 'إنهاء ملء الشاشة',
    playerLoading: 'جارٍ تحضير اللعبة...',
    playerLoadingGameTitle: 'جارٍ تحميل اللعبة الآن',
    playerLoadingGameSubtitle: 'يرجى الانتظار لحظات حتى تكتمل ملفات التشغيل...',
    playerNotFound: 'اللعبة غير موجودة أو تم إخفاؤها مؤقتًا.',
    // Cross-Game In-Portal Ads & In-Game Ads
    promoAdTag: 'إعلان داخل المنصة · ألعاب أخرى على MO GAMES',
    promoAdDismiss: 'إخفاء الإعلان',
    promoAdPlayNow: 'جرّبها الآن',
    promoMoreGamesTitle: 'ألعاب مقترحة',
    inGameAdBadge: 'إعلان لعبة',
    inGameAdSkip: 'تخطي الإعلان',
    inGameAdWait: 'تخطي خلال',
    inGameAdVisit: 'العب / افتح الإعلان',
    telegramClickHint: 'اضغط على رابط تيليجرام أعلاه لإظهار عداد المتابعة',
    // Admin Auth (Password Only)
    adminAuthTitle: 'تسجيل دخول لوحة الإدارة',
    adminSetupTitle: 'إعداد كلمة مرور الإدارة لأول مرة',
    adminSetupDesc:
      'لم يتم تعيين كلمة مرور للإدارة بعد. أنشئ كلمة مرور قوية لحماية لوحة رفع وإدارة الألعاب.',
    adminLoginDesc:
      'هذه المنطقة محمية بكلمة مرور الإدارة فقط. لا يُسمح للزوار بإضافة أو تعديل أو حذف الألعاب.',
    passwordLabel: 'كلمة المرور',
    confirmPasswordLabel: 'تأكيد كلمة المرور',
    passwordPlaceholder: 'أدخل كلمة مرور من 6 أحرف على الأقل',
    setupSubmit: 'حفظ كلمة المرور والدخول',
    loginSubmit: 'تسجيل الدخول',
    logoutBtn: 'تسجيل الخروج',
    // Admin Dashboard & Full Analytics
    adminDashboardTitle: 'لوحة تحكم MO GAMES',
    adminDashboardSubtitle: 'إضافة ألعاب HTML5 بصيغة ZIP وإدارة المكتبة والتحليلات الكاملة.',
    kpiTotalGames: 'إجمالي الألعاب',
    kpiTotalPlays: 'إجمالي مرات التشغيل',
    kpiTotalLikes: 'إجمالي الإعجابات',
    kpiTotalDislikes: 'إجمالي عدم الإعجاب',
    kpiPublished: 'الألعاب المنشورة',
    kpiHidden: 'الألعاب المخفية',
    kpiStorageUsed: 'مساحة التخزين المستخدمة',
    kpiAvgPlays: 'متوسط التشغيل لكل لعبة',
    kpiLikeRate: 'نسبة التفاعل بالإعجاب',
    kpiAvgPlayDuration: 'متوسط مدة اللعب',
    kpiLongestPlayDuration: 'أطول مدة لعب',
    kpiSuggestedPlayRange: 'مدى اقتراح مدة اللعب',
    kpiOpenReports: 'بلاغات مفتوحة',
    kpiTotalSessions: 'جلسات اللعب المسجلة',
    kpiTotalImpressions: 'مرات الظهور',
    kpiCtr: 'نسبة النقر (CTR)',
    kpiInteractionRate: 'معدل التفاعل',
    kpiTotalInteractions: 'إجمالي التفاعلات',
    viewsLabel: 'مشاهدة',
    problemsLabel: 'المشاكل',
    tabAddGame: 'إضافة لعبة جديدة',
    tabManageGames: 'إدارة الألعاب',
    tabAnalytics: 'الإحصائيات والخوارزميات',
    tabReports: 'البلاغات',
    tabAdsSettings: 'الإعلانات والروابط',
    analyticsCategoryTitle: 'تحليل التصنيفات وتوزيع المكتبة',
    analyticsTopGamesTitle: 'أفضل الألعاب أداءً',
    analyticsDurationTitle: 'إحصائيات كل لعبة (الظهور، النقر، التفاعل، المشاكل، والخوارزمية)',
    analyticsNoData: 'أضف ألعابًا لعرض الإحصائيات التفصيلية للمنصة.',
    reportsTitle: 'بلاغات اللاعبين عن مشاكل الألعاب',
    reportsEmpty: 'لا توجد بلاغات عن مشاكل الألعاب حاليًا.',
    reportStatusOpen: 'مفتوح',
    reportStatusResolved: 'تم الحل',
    reportMarkResolved: 'تحديد كمحلول',
    reportReopen: 'إعادة فتح',
    reportDelete: 'حذف البلاغ',
    // Add Game Form
    gameNameLabel: 'اسم اللعبة',
    gameNamePlaceholder: 'مثال: سباق الصحراء',
    gameDescLabel: 'وصف اللعبة',
    gameDescPlaceholder: 'اكتب وصفًا مختصرًا للعبة يظهر للاعبين ويساعد في البحث...',
    gameCategoryLabel: 'التصنيف',
    orientationLabel: 'اتجاه شاشة اللعب',
    orientationResponsive: 'تلقائي (متجاوب)',
    orientationLandscape: 'أفقي (عرضي 16:9)',
    orientationPortrait: 'عمودي (طولي 9:16)',
    deviceCompatLabel: 'التوافق مع الأجهزة',
    deviceCompatBoth: 'متوافق مع الجوال والكمبيوتر',
    deviceCompatMobile: 'متوافق مع الجوال فقط',
    deviceCompatDesktop: 'متوافق مع الكمبيوتر فقط',
    coverUploadLabel: 'صورة غلاف اللعبة بمقاس 1:1 مربعة (أي صيغة حتى 10 ميجابايت)',
    coverUploadHint: 'اختر أي صورة من الهاتف أو الكمبيوتر (تُقص تلقائيًا 1:1)',
    zipUploadLabel: 'ملف اللعبة (ZIP أو ملف HTML5 حتى 50 ميجابايت)',
    zipUploadHint: 'أرشيف ZIP يحتوي على index.html وملفاته، أو ملف .html مباشرة',
    gameSourceLabel: 'طريقة إضافة اللعبة',
    gameSourceZip: 'رفع ملف (ZIP / HTML5)',
    gameSourceUrl: 'رابط موقع لعبة (URL)',
    gameUrlLabel: 'رابط موقع اللعبة الخارجي',
    gameUrlPlaceholder: 'https://example.com/game',
    gameUrlHint: 'أدخل رابط صفحة اللعبة المباشر (يبدأ بـ https:// أو http://) ليتم تشغيلها داخل الموقع.',
    websiteGameBadge: 'رابط موقع',
    openExternalSite: 'فتح في نافذة جديدة',
    newCategoryBtn: '+ قائمة جديدة',
    newCategoryArLabel: 'اسم القائمة الجديدة (عربي)',
    newCategoryArPlaceholder: 'مثال: رعب، سيارات، طبخ...',
    newCategoryEnLabel: 'الاسم بالإنجليزية (اختياري)',
    newCategoryEnPlaceholder: 'e.g. Horror',
    addCategorySubmit: 'إضافة القائمة',
    addingCategoryBtn: 'جارٍ الإضافة...',
    customCategoriesTitle: 'القوائم الإضافية',
    deleteCategoryBtn: 'حذف القائمة',
    initialStatusLabel: 'حالة النشر',
    statusPublished: 'منشورة للزوار',
    statusHidden: 'مخفية مؤقتًا',
    previewBeforePublishBtn: 'معاينة اللعبة قبل النشر',
    publishGameBtn: 'إضافة ونشر اللعبة',
    publishingBtn: 'جارٍ الرفع والنشر...',
    previewingBtn: 'جارٍ فحص واستخراج ZIP...',
    previewModalTitle: 'معاينة اللعبة قبل النشر',
    closePreview: 'إغلاق المعاينة',
    zipVerifiedPrefix: 'تم التحقق من ملفات اللعبة:',
    filesUnit: 'ملف',
    // Manage Table/Cards
    manageEmpty: 'لا توجد ألعاب في لوحة الإدارة بعد. أضف أول لعبة من تبويب إضافة لعبة.',
    editBtn: 'تعديل',
    previewBtn: 'معاينة',
    hideBtn: 'إخفاء',
    showBtn: 'نشر',
    moveUpBtn: 'تحريك لأعلى',
    moveDownBtn: 'تحريك لأسفل',
    deleteBtn: 'حذف',
    confirmDeleteTitle: 'تأكيد حذف اللعبة',
    confirmDeleteDesc: 'هل أنت متأكد من حذف هذه اللعبة نهائيًا؟ سيتم حذف ملفاتها وصورة الغلاف.',
    confirmDeleteBtn: 'نعم، احذف اللعبة',
    cancelBtn: 'إلغاء',
    editModalTitle: 'تعديل بيانات وملفات اللعبة',
    replaceCoverOptional: 'تغيير صورة الغلاف (1:1 مربعة - اختياري)',
    replaceZipOptional: 'استبدال ملف اللعبة ZIP (اختياري)',
    saveChangesBtn: 'حفظ التعديلات',
    savingBtn: 'جارٍ الحفظ...',
    addedOn: 'تاريخ الإضافة',
    fileSizeLabel: 'الحجم',
    loading: 'جارٍ التحميل...',
  },
  en: {
    brand: 'MO GAMES',
    navHome: 'Home',
    navRecent: 'Recent',
    navPopular: 'Most Played',
    navCategories: 'Categories',
    navAdmin: 'Admin',
    navTelegram: 'Telegram',
    navSupport: 'Support',
    navSuggested: 'Suggested',
    switchLang: 'AR',
    switchLangLabel: 'التبديل إلى العربية',
    heroTitle: 'MO GAMES',
    heroSubtitle:
      'A fast, mobile-first arcade portal built for instant web gameplay across phones, tablets, and desktops.',
    heroExploreBtn: 'Browse Games',
    heroAdminBtn: 'Manage Games',
    availableGamesLabel: 'games available',
    searchPlaceholder: 'Search games by title or description...',
    searchAria: 'Search games',
    clearSearch: 'Clear search',
    allCategories: 'All',
    deviceFilterLabel: 'Device Compatibility',
    deviceAll: 'All Devices',
    deviceMobile: 'Mobile',
    deviceDesktop: 'Desktop',
    deviceAlgorithmMobileNote: 'Optimized for mobile play',
    deviceAlgorithmDesktopNote: 'Optimized for desktop play',
    playerSaveProgressTitle: 'Save your likes and play history with Google',
    playerSaveProgressBtn: 'Save Progress with Google',
    playerSyncActive: 'Cloud progress sync active',
    playerSignOutBtn: 'Sign Out Player',
    recentlyPlayedTitle: 'Recently Played',
    playedTimesLabel: 'your plays',
    suggestedTitle: 'Suggested Games',
    recentlyAddedTitle: 'Recently Added',
    mostPlayedTitle: 'Most Played',
    catalogTitle: 'Smart Game Library',
    likeBtn: 'Like',
    likedBtn: 'Liked',
    dislikeBtn: 'Dislike',
    dislikedBtn: 'Disliked',
    reportIssueBtn: 'Report Issue',
    reportModalTitle: 'Report a Game Issue',
    reportReasonLabel: 'Issue Type',
    reportDetailsLabel: 'Additional Details (Optional)',
    reportDetailsPlaceholder: 'Describe what went wrong...',
    reportSubmitBtn: 'Submit Report',
    reportSubmittingBtn: 'Submitting...',
    reportSuccessMsg: 'Issue report submitted to platform admins.',
    sortLabel: 'Ranking Algorithm',
    sortSmart: 'Recommended',
    sortPopular: 'Most Played',
    sortMostLiked: 'Most Liked',
    sortRecent: 'Recently Added',
    sortManual: 'Custom Order',
    playNow: 'Play Game',
    noGamesTitle: 'No Published Games Yet',
    noGamesDesc:
      'Sign in to the Admin Dashboard to upload a game cover image and HTML5 ZIP package to publish it live for visitors.',
    noSearchResultsTitle: 'No Matching Games Found',
    noSearchResultsDesc: 'Try a different search keyword, category, or device filter.',
    resetFilters: 'Show All Games',
    goToAdmin: 'Open Admin Dashboard',
    developerCredit: `Developer: ${DEVELOPER_NAME_EN}`,
    footerCopy: `MO GAMES — Developed by ${DEVELOPER_NAME_EN}`,
    playerBackHome: 'Back to Home',
    playerRestart: 'Restart Game',
    playerFullscreen: 'Fullscreen',
    playerExitFullscreen: 'Exit Fullscreen',
    playerLoading: 'Preparing game...',
    playerLoadingGameTitle: 'Loading Game',
    playerLoadingGameSubtitle: 'Please wait while the game files load...',
    playerNotFound: 'This game does not exist or is currently hidden.',
    promoAdTag: 'Portal Promo · More Games on MO GAMES',
    promoAdDismiss: 'Dismiss Promo',
    promoAdPlayNow: 'Play This Next',
    promoMoreGamesTitle: 'Suggested Games',
    inGameAdBadge: 'Game Ad',
    inGameAdSkip: 'Skip Ad',
    inGameAdWait: 'Skip in',
    inGameAdVisit: 'Open Ad',
    telegramClickHint: 'Click the Telegram link above to reveal the continue timer',
    adminAuthTitle: 'Admin Dashboard Sign In',
    adminSetupTitle: 'First-Time Admin Password Setup',
    adminSetupDesc:
      'No admin password is set yet. Create a password to protect game uploads, editing, and deletion.',
    adminLoginDesc:
      'Restricted to platform administrators via password. Visitors cannot add, modify, or delete games.',
    passwordLabel: 'Password',
    confirmPasswordLabel: 'Confirm Password',
    passwordPlaceholder: 'Enter at least 6 characters',
    setupSubmit: 'Save Password & Enter',
    loginSubmit: 'Sign In',
    logoutBtn: 'Sign Out',
    adminDashboardTitle: 'MO GAMES Admin Dashboard',
    adminDashboardSubtitle: 'Upload HTML5 ZIP games, manage assets, and inspect full analytics.',
    kpiTotalGames: 'Total Games',
    kpiTotalPlays: 'Total Plays',
    kpiTotalLikes: 'Total Likes',
    kpiTotalDislikes: 'Total Dislikes',
    kpiPublished: 'Published',
    kpiHidden: 'Hidden',
    kpiStorageUsed: 'Storage Used',
    kpiAvgPlays: 'Avg Plays / Game',
    kpiLikeRate: 'Like Rate',
    kpiAvgPlayDuration: 'Avg Play Duration',
    kpiLongestPlayDuration: 'Longest Play Duration',
    kpiSuggestedPlayRange: 'Suggested Play Duration',
    kpiOpenReports: 'Open Reports',
    kpiTotalSessions: 'Play Sessions',
    kpiTotalImpressions: 'Impressions',
    kpiCtr: 'Click Rate (CTR)',
    kpiInteractionRate: 'Interaction Rate',
    kpiTotalInteractions: 'Interactions',
    viewsLabel: 'Views',
    problemsLabel: 'Issues',
    tabAddGame: 'Add New Game',
    tabManageGames: 'Manage Games',
    tabAnalytics: 'Analytics & Algorithms',
    tabReports: 'Reports',
    tabAdsSettings: 'Ads & Links',
    analyticsCategoryTitle: 'Category Breakdown & Library Share',
    analyticsTopGamesTitle: 'Top Performing Games',
    analyticsDurationTitle: 'Per-Game Stats (Impressions, CTR, Engagement, Issues & Algorithm)',
    analyticsNoData: 'Upload games to view full platform analytics.',
    reportsTitle: 'Player Game Issue Reports',
    reportsEmpty: 'No game issue reports submitted yet.',
    reportStatusOpen: 'Open',
    reportStatusResolved: 'Resolved',
    reportMarkResolved: 'Mark Resolved',
    reportReopen: 'Reopen',
    reportDelete: 'Delete Report',
    gameNameLabel: 'Game Title',
    gameNamePlaceholder: 'e.g. Desert Drift',
    gameDescLabel: 'Game Description',
    gameDescPlaceholder: 'Short game description shown to players and used for search...',
    gameCategoryLabel: 'Category',
    orientationLabel: 'Screen Orientation',
    orientationResponsive: 'Responsive (Auto)',
    orientationLandscape: 'Landscape (16:9)',
    orientationPortrait: 'Portrait (9:16)',
    deviceCompatLabel: 'Device Compatibility',
    deviceCompatBoth: 'Mobile & Desktop',
    deviceCompatMobile: 'Mobile Only',
    deviceCompatDesktop: 'Desktop Only',
    coverUploadLabel: '1:1 Square Cover Image (Any image up to 10 MB)',
    coverUploadHint: 'Choose any image from phone or computer (auto 1:1 crop)',
    zipUploadLabel: 'Game Package (.zip or .html up to 50 MB)',
    zipUploadHint: 'ZIP archive containing index.html & assets, or a standalone .html file',
    gameSourceLabel: 'Game Source',
    gameSourceZip: 'Upload Package (ZIP / HTML5)',
    gameSourceUrl: 'Website URL',
    gameUrlLabel: 'Game Website URL',
    gameUrlPlaceholder: 'https://example.com/game',
    gameUrlHint: 'Enter a direct playable game URL (starts with https:// or http://) to embed inside the portal.',
    websiteGameBadge: 'Website URL',
    openExternalSite: 'Open in New Tab',
    newCategoryBtn: '+ New Category',
    newCategoryArLabel: 'New Category Name (Arabic)',
    newCategoryArPlaceholder: 'e.g. رعب',
    newCategoryEnLabel: 'English Name (Optional)',
    newCategoryEnPlaceholder: 'e.g. Horror',
    addCategorySubmit: 'Add Category',
    addingCategoryBtn: 'Adding...',
    customCategoriesTitle: 'Custom Categories',
    deleteCategoryBtn: 'Delete Category',
    initialStatusLabel: 'Initial Visibility',
    statusPublished: 'Published',
    statusHidden: 'Hidden',
    previewBeforePublishBtn: 'Preview Before Publishing',
    publishGameBtn: 'Add & Publish Game',
    publishingBtn: 'Uploading & Publishing...',
    previewingBtn: 'Inspecting & Extracting ZIP...',
    previewModalTitle: 'Pre-Publish Game Preview',
    closePreview: 'Close Preview',
    zipVerifiedPrefix: 'Game package verified:',
    filesUnit: 'files',
    manageEmpty: 'No games uploaded yet. Add your first HTML5 game from the Add New Game tab.',
    editBtn: 'Edit',
    previewBtn: 'Preview',
    hideBtn: 'Hide',
    showBtn: 'Publish',
    moveUpBtn: 'Move up',
    moveDownBtn: 'Move down',
    deleteBtn: 'Delete',
    confirmDeleteTitle: 'Confirm Game Deletion',
    confirmDeleteDesc:
      'Are you sure you want to permanently delete this game and all of its extracted files?',
    confirmDeleteBtn: 'Yes, Delete Game',
    cancelBtn: 'Cancel',
    editModalTitle: 'Edit Game Details & Assets',
    replaceCoverOptional: 'Replace 1:1 Cover Image (Optional)',
    replaceZipOptional: 'Replace Game ZIP Archive (Optional)',
    saveChangesBtn: 'Save Changes',
    savingBtn: 'Saving...',
    addedOn: 'Added',
    fileSizeLabel: 'Size',
    loading: 'Loading...',
  },
} as const;
