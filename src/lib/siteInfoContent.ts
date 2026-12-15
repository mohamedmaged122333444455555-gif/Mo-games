import type { Language } from '../types/game.ts';
import { DEVELOPER_NAME_AR, DEVELOPER_NAME_EN } from './i18n.ts';

export type SiteInfoTab = 'about' | 'faq' | 'safety' | 'privacy' | 'copyright';

export const SITE_INFO_TABS: readonly SiteInfoTab[] = [
  'about',
  'faq',
  'safety',
  'privacy',
  'copyright',
];

export interface SiteInfoSectionPoint {
  title: string;
  body: string;
}

export interface SiteFaqEntry {
  id: string;
  question: string;
  answer: string;
}

export interface SiteInfoBundle {
  heading: string;
  intro: string;
  points: readonly SiteInfoSectionPoint[];
}

export function isValidSiteInfoTab(value: unknown): value is SiteInfoTab {
  return typeof value === 'string' && (SITE_INFO_TABS as readonly string[]).includes(value);
}

export function getSiteInfoCopy(
  lang: Language,
  developerName?: string
): {
  tabs: Record<SiteInfoTab, string>;
  about: SiteInfoBundle;
  safety: SiteInfoBundle;
  privacy: SiteInfoBundle;
  copyright: SiteInfoBundle;
  faqTitle: string;
  faqIntro: string;
  faqs: readonly SiteFaqEntry[];
} {
  const resolvedDev =
    developerName?.trim() || (lang === 'ar' ? DEVELOPER_NAME_AR : DEVELOPER_NAME_EN);

  if (lang === 'en') {
    return {
      tabs: {
        about: 'About MO GAMES',
        faq: 'FAQ',
        safety: 'Safety Terms',
        privacy: 'Privacy Policy',
        copyright: 'Copyright',
      },
      about: {
        heading: 'About MO GAMES',
        intro:
          'MO GAMES is a fast, mobile-first HTML5 arcade portal designed for instant browser play across smartphones, tablets, and desktop computers without heavy downloads.',
        points: [
          {
            title: 'Platform Mission',
            body: 'Provide instant access to curated web games organized by category, device compatibility, and screen orientation so every game feels smooth on your device.',
          },
          {
            title: 'Creator & Management',
            body: `Developed and maintained by ${resolvedDev}. Game creators are clearly credited alongside each game, with quick developer catalog browsing inside the player.`,
          },
          {
            title: 'Installable App Experience',
            body: 'MO GAMES supports Progressive Web App installation so you can add it to your home screen and launch games in a dedicated app window.',
          },
        ],
      },
      safety: {
        heading: 'Safety & Usage Terms',
        intro:
          'Player safety and device integrity come first on MO GAMES. All games and links published on the platform follow strict sandbox and review rules.',
        points: [
          {
            title: 'Sandboxed Game Execution',
            body: 'Uploaded HTML5 packages run inside an isolated browser sandbox with restricted permissions so games cannot read your account tokens or access unauthorized host resources.',
          },
          {
            title: 'Package & URL Screening',
            body: 'Every uploaded ZIP package is scanned to block executable binaries or unsafe server scripts, and external game links are validated to allow safe HTTP/HTTPS protocols only.',
          },
          {
            title: 'Player Reporting & Moderation',
            body: 'If you encounter a broken game, inappropriate content, or suspicious link, use the "Report Issue" button inside any game page so administrators can review and act quickly.',
          },
          {
            title: 'Acceptable Use',
            body: 'Automated scraping, unauthorized redistribution of hosted game packages, or attempts to bypass platform security controls are strictly prohibited.',
          },
        ],
      },
      privacy: {
        heading: 'Privacy Policy',
        intro:
          'MO GAMES respects your privacy and keeps data collection minimal, transparent, and strictly tied to core gameplay features.',
        points: [
          {
            title: 'Guest Browsing Data',
            body: 'When playing as a guest, your likes, dislikes, recent play history, and install-banner preference are saved locally in your browser storage on your device.',
          },
          {
            title: 'Optional Accounts & Google Sign-In',
            body: 'If you choose to create an account or sign in with Google, only essential profile details (name, email, optional unique username, and synced game progress) are stored to keep your progress across devices.',
          },
          {
            title: 'No Ad Tracking or Data Selling',
            body: 'MO GAMES does not sell personal information or inject invasive third-party advertising trackers into your account data.',
          },
          {
            title: 'Your Control',
            body: 'You can sign out at any time from the top navigation bar or clear your local browser data whenever you wish.',
          },
        ],
      },
      copyright: {
        heading: 'Copyright & Intellectual Property',
        intro: `© ${new Date().getFullYear()} MO GAMES — All rights reserved. Developed by ${resolvedDev}.`,
        points: [
          {
            title: 'Platform Code & Brand Rights',
            body: 'The MO GAMES name, interface design, logo assets, recommendation layout, and platform architecture are proprietary to MO GAMES and its developer.',
          },
          {
            title: 'Game Developer Attribution',
            body: 'Each hosted or linked HTML5 game remains the intellectual property of its respective creator or studio, whose name is displayed directly on the game page.',
          },
          {
            title: 'Rights & Takedown Requests',
            body: 'If you are a copyright holder and believe a published game or cover violates your rights, please notify platform administration via the in-game Report button or official Telegram channel for prompt review and removal.',
          },
        ],
      },
      faqTitle: 'Frequently Asked Questions',
      faqIntro: 'Quick answers to common questions about playing, installing, accounts, and safety on MO GAMES.',
      faqs: [
        {
          id: 'faq-free',
          question: 'Are games on MO GAMES free and playable without downloading?',
          answer:
            'Yes. All games run directly in your browser using HTML5 with no extra installers required.',
        },
        {
          id: 'faq-install',
          question: 'How can I install MO GAMES like an app on my phone or computer?',
          answer:
            'Click the "Install App" button in the top bar or homepage banner. On Android or Desktop Chrome/Edge it installs directly; on iPhone/iPad open Safari Share and select "Add to Home Screen".',
        },
        {
          id: 'faq-sync',
          question: 'How do I save my likes and recently played games across devices?',
          answer:
            'Sign in with a MO GAMES account or Google Sign-In from the top bar so your favorites and play history stay synced.',
        },
        {
          id: 'faq-safety',
          question: 'Are uploaded HTML5 games safe to run?',
          answer:
            'Yes. Packages are checked for forbidden file types during upload and run inside a restricted iframe sandbox isolated from your main session.',
        },
        {
          id: 'faq-report',
          question: 'What should I do if a game does not load or has a problem?',
          answer:
            'Click "Report Issue" below the game player, choose the reason, and submit it directly to the platform admins.',
        },
      ],
    };
  }

  return {
    tabs: {
      about: 'حول الموقع',
      faq: 'الأسئلة الشائعة',
      safety: 'شروط الأمان',
      privacy: 'سياسة الخصوصية',
      copyright: 'حقوق الطبع والنشر',
    },
    about: {
      heading: 'حول موقع MO GAMES',
      intro:
        'منصة MO GAMES هي بوابة ألعاب HTML5 عربية سريعة ومتوافقة مع الهواتف والأجهزة اللوحية والكمبيوتر، مصممة للتشغيل الفوري داخل المتصفح دون تحميل ملفات ثقيلة.',
      points: [
        {
          title: 'رسالة المنصة',
          body: 'توفير تجربة لعب سلسة ومرتبة حسب التصنيف وتوافق الجهاز واتجاه الشاشة بحيث تفتح كل لعبة بأفضل أداء ممكن على جهازك.',
        },
        {
          title: 'التطوير والإدارة',
          body: `تم تصميم وتطوير المنصة بواسطة ${resolvedDev}، مع إظهار اسم مطور كل لعبة بشكل واضح وإمكانية تصفح جميع ألعاب نفس المطور بضغطة واحدة.`,
        },
        {
          title: 'تجربة تطبيق متكاملة',
          body: 'يدعم الموقع التثبيت كتطبيق على الهاتف والكمبيوتر لفتح مكتبة الألعاب مباشرة من الشاشة الرئيسية بملء الشاشة.',
        },
      ],
    },
    safety: {
      heading: 'شروط الأمان والاستخدام',
      intro:
        'سلامة الزوار وأجهزتهم أولوية أساسية في MO GAMES؛ وتخضع جميع الألعاب والروابط المنشورة لضوابط فحص وعزل صارمة.',
      points: [
        {
          title: 'تشغيل معزول داخل بيئة آمنة (Sandbox)',
          body: 'تعمل ألعاب HTML5 المرفوعة داخل إطار عزل مقيّد الصلاحيات يمنع الوصول إلى بيانات جلستك الأساسية أو ملفات جهازك.',
        },
        {
          title: 'فحص الملفات والروابط قبل النشر',
          body: 'يتم فحص حزم ZIP تلقائيًا لمنع أي ملفات تنفيذية أو برمجيات خادمة ضارة، كما يتم التحقق من صحة وأمان روابط الألعاب الخارجية (HTTP/HTTPS فقط).',
        },
        {
          title: 'الإبلاغ عن المشاكل والمراجعة الفورية',
          body: 'في حال ملاحظة أي لعبة معطلة أو محتوى غير مناسب أو رابط مشبوه، يمكنك استخدام زر «إبلاغ عن مشكلة» داخل صفحة اللعبة ليصل البلاغ فورًا للإدارة.',
        },
        {
          title: 'ضوابط الاستخدام السليم',
          body: 'يُحظر محاولة استغلال المنصة أو سحب ملفات الألعاب بشكل آلي أو إعادة نشرها دون تصريح أو تعطيل آليات الحماية.',
        },
      ],
    },
    privacy: {
      heading: 'سياسة الخصوصية',
      intro:
        'نلتزم في MO GAMES باحترام خصوصية المستخدمين والاقتصار على الحد الأدنى الضروري لتشغيل الميزات الأساسية للمنصة.',
      points: [
        {
          title: 'بيانات التصفح للزوار',
          body: 'عند التصفح دون تسجيل دخول، يتم حفظ إعجاباتك وسجل آخر الألعاب التي لعبتها وتفضيلات إخفاء رسالة التثبيت محليًا على متصفحك فقط.',
        },
        {
          title: 'الحسابات وتسجيل الدخول عبر Google',
          body: 'عند اختيارك إنشاء حساب أو تسجيل الدخول عبر Google، تُحفظ بيانات الحساب الأساسية فقط (الاسم، البريد الإلكتروني، اسم المستخدم الاختياري، وسجل التقدم) لمزامنة مفضلتك بين أجهزتك.',
        },
        {
          title: 'عدم بيع البيانات أو التتبع الإعلاني',
          body: 'لا تقوم منصة MO GAMES ببيع بيانات المستخدمين أو مشاركتها مع جهات تسويقية أو شبكات تتبع خارجية.',
        },
        {
          title: 'التحكم ببياناتك',
          body: 'يمكنك تسجيل الخروج في أي وقت من الشريط العلوي أو مسح بيانات التخزين المحلي في متصفحك متى شئت.',
        },
      ],
    },
    copyright: {
      heading: 'حقوق الطبع والنشر والملكية الفكرية',
      intro: `© ${new Date().getFullYear()} MO GAMES — جميع الحقوق محفوظة. تطوير: ${resolvedDev}.`,
      points: [
        {
          title: 'حقوق المنصة والهوية البصرية',
          body: 'الاسم التجاري MO GAMES وتصميم الواجهة والشعارات والبرمجيات الخاصة بالمنصة مملوكة بالكامل لمطور الموقع ولا يجوز نسخها أو إعادة نشرها دون إذن.',
        },
        {
          title: 'حقوق مطوري الألعاب',
          body: 'تبقى جميع حقوق الملكية الفكرية لكل لعبة معروضة محفوظة لمطورها أو الاستوديو الناشر لها، ويُذكر اسم المطور بوضوح داخل صفحة اللعبة.',
        },
        {
          title: 'طلبات إزالة المحتوى وحقوق النشر',
          body: 'إذا كنت مالكًا لحقوق نشر وترى أن أي لعبة أو صورة غلاف منشورة تنتهك حقوقك، يرجى التواصل مع الإدارة عبر زر الإبلاغ داخل اللعبة أو قناة تيليجرام الرسمية ليتم المراجعة والإزالة فورًا.',
        },
      ],
    },
    faqTitle: 'الأسئلة الشائعة',
    faqIntro: 'إجابات سريعة على أكثر الأسئلة شيوعًا حول اللعب، تثبيت التطبيق، الحسابات، والأمان في MO GAMES.',
    faqs: [
      {
        id: 'faq-free',
        question: 'هل ألعاب MO GAMES مجانية وتعمل بدون تحميل؟',
        answer:
          'نعم، جميع الألعاب مجانية وتعمل مباشرة داخل المتصفح بتقنية HTML5 على الهاتف والكمبيوتر دون الحاجة لتحميل أو تثبيت ملفات إضافية.',
      },
      {
        id: 'faq-install',
        question: 'كيف يمكنني تثبيت الموقع كتطبيق على هاتفي أو جهاز الكمبيوتر؟',
        answer:
          'اضغط على زر «تثبيت التطبيق» في الشريط العلوي أو رسالة التثبيت في الصفحة الرئيسية. في أندرويد والكمبيوتر يتم التثبيت بضغطة واحدة، وعلى آيفون وآيباد اختر زر المشاركة ثم «إضافة إلى الصفحة الرئيسية».',
      },
      {
        id: 'faq-sync',
        question: 'كيف أحفظ ألعابي المفضلة وسجل لعبي عند تغيير الجهاز؟',
        answer:
          'قم بتسجيل الدخول عبر حسابك أو بحساب Google من الأعلى ليتم حفظ ومزامنة الألعاب التي أعجبتك وسجل لعبك تلقائيًا.',
      },
      {
        id: 'faq-safety',
        question: 'هل الألعاب المرفوعة على الموقع آمنة للتشغيل؟',
        answer:
          'نعم، يتم فحص جميع الملفات عند الرفع ومنع الملفات التنفيذية الضارة، كما يتم تشغيل الألعاب داخل إطار عزل مقيّد الصلاحيات لحماية جهازك.',
      },
      {
        id: 'faq-report',
        question: 'ماذا أفعل إذا توقفت لعبة عن العمل أو وجدت مشكلة؟',
        answer:
          'اضغط على زر «إبلاغ عن مشكلة» أسفل شاشة اللعبة واختر نوع المشكلة ليصل التنبيه فورًا إلى إدارة المنصة.',
      },
    ],
  };
}
