import type { Locale } from '@/i18n/config'

export interface LegalDocument {
  updatedAt: string
  sections: { id: string; title: string; body: string[] }[]
  disclaimer: string
}
export type LegalDocumentKind = 'privacy' | 'terms'

// Keep section links stable when a visitor switches language.
type Section = [id: string, enTitle: string, arTitle: string, en: string, ar: string]
const privacy: Section[] = [
  ['account', 'Registration and sign-in', 'التسجيل وتسجيل الدخول',
    'When you register by email, Supabase Auth handles your email address, password, verification and recovery. If you choose Google, we receive an account identifier and the profile details Google shares, such as your name, email and photo. TestCraft does not receive your Google password.',
    'عند التسجيل بالبريد الإلكتروني، تتولى خدمة Supabase Auth معالجة عنوان بريدك وكلمة المرور والتحقق من الحساب واستعادته. إذا اخترت Google، نتلقى معرّف الحساب والتفاصيل التي تشاركها Google مثل الاسم والبريد والصورة. لا تتلقى TestCraft كلمة مرور حسابك في Google.'],
  ['profile', 'Your profile', 'ملفك الشخصي',
    'We use your user ID, username, display name, role and optional photo to identify your account, display your profile and control access. You can edit your profile in Settings. Uploaded avatars have a public image URL, so use an image you are comfortable sharing.',
    'نستخدم معرّف الحساب واسم المستخدم واسم العرض والدور والصورة الاختيارية للتعرّف على حسابك وعرض ملفك وتحديد صلاحياتك. يمكنك تعديل الملف من الإعدادات. للصورة التي ترفعها رابط عام، فاختر صورة تقبل مشاركتها.'],
  ['learning', 'Learning and assessment records', 'سجل التعلّم والتقييمات',
    'We record lesson visits and completion, progress through modules and paths, and earned badges so you can resume and see your progress. We keep exercise answers, assessment attempts, submission times, scores, review status and feedback to grade work and show results across attempts. Authorized reviewers can read submissions and record feedback. Practice reports can include descriptions, screenshots or evidence links you supply. Use fictional examples and remove personal details.',
    'نسجّل فتح الدروس وإكمالها والتقدّم في الوحدات والمسارات والشارات المكتسبة لتتمكن من المتابعة ومراجعة تقدّمك. نحفظ إجابات التمارين ومحاولات التقييم وأوقات التسليم والدرجات وحالة المراجعة والملاحظات للتصحيح وعرض نتائج المحاولات. يستطيع المراجعون المخوّلون قراءة الإجابات وتدوين الملاحظات. قد تشمل تقارير التدريب وصفًا أو صورًا أو روابط أدلة تضيفها. استخدم أمثلة وهمية واحذف التفاصيل الشخصية.'],
  ['administration', 'Account support and statistics', 'دعم الحسابات والإحصاءات',
    'Authorized administrators can check account status, progress and review history to help learners and manage access. Internal statistics include counts of accounts, completed lessons and submitted work. The public curriculum figures describe published content.',
    'يمكن للمسؤولين المخوّلين الاطّلاع على حالة الحساب والتقدّم وسجل المراجعات لمساعدة المتعلّمين وإدارة الوصول. تشمل الإحصاءات الداخلية أعداد الحسابات والدروس المكتملة والأعمال المسلّمة. تعرض إحصاءات المنهج العامة أعداد المحتوى المنشور.'],
  ['feedback', 'Platform feedback and issue reports', 'ملاحظات المنصة وبلاغات المشكلات',
    'When you submit platform feedback, we store your user ID, chosen category, subject, description, optional steps to reproduce or page reference, submission status, timestamps and any public administrator response. We attach the page path without query parameters, language, application version if available and a short browser and operating system summary. Do not include passwords, tokens, private links or assessment answers in your report. Administrators may record internal triage notes and status-change audit records that are separated by access controls and remain invisible to submitting users.',
    'عند إرسال ملاحظة أو بلاغ حول المنصة، نحفظ معرّف حسابك والتصنيف المختار والعنوان والوصف وخطوات التكرار أو مرجع الصفحة الاختيارية وحالة البلاغ والتواريخ وأي رد معلن من الإدارة. نرفق مسار الصفحة دون معاملات الرابط واللغة وإصدار التطبيق إن توفّر وملخصًا للمتصفح ونظام التشغيل. تجنّب تضمين كلمات المرور والرموز والروابط الخاصة وإجابات التقييمات في بلاغك. قد يدوّن المديرون ملاحظات داخلية وسجلًا لتغييرات الحالة وتخضع هذه السجلات لضوابط صلاحيات منفصلة ولا تظهر للمستخدمين.'],
  ['storage', 'Cookies and browser storage', 'ملفات الارتباط وتخزين المتصفح',
    'Session cookies help keep you signed in and renew your session. A language cookie remembers your choice for up to one year. The browser stores your theme locally and can keep draft assessment answers in the current tab until submission. Clearing browser data can remove drafts and preferences or sign you out. It does not erase submitted work. Sign out and close the tab on shared devices.',
    'تساعد ملفات ارتباط الجلسة على إبقائك مسجّل الدخول وتجديد الجلسة. يتذكّر ملف ارتباط اللغة اختيارك لمدة تصل إلى سنة. يحفظ المتصفح المظهر محليًا وقد يحتفظ بمسودة إجابات التقييم في علامة التبويب الحالية حتى التسليم. قد يؤدي مسح بيانات المتصفح إلى فقدان المسودة والتفضيلات أو تسجيل خروجك، وتبقى الإجابات المسلّمة محفوظة على الخادم. سجّل الخروج وأغلق علامة التبويب على الأجهزة المشتركة.'],
  ['providers', 'Services that process information', 'الخدمات التي تعالج المعلومات',
    'Netlify hosts the site and handles web requests. Supabase provides authentication, database and file storage. These services may process technical information such as IP addresses, request times and error logs to operate and protect the service. Google handles Google sign-in if you choose it. If administrators use the optional OpenAI lesson authoring tool, it sends the lesson specification to OpenAI. Email inquiries pass through email providers and include your address, message and attachments.',
    'تستضيف Netlify الموقع وتعالج طلبات الويب، وتوفّر Supabase المصادقة وقاعدة البيانات وتخزين الملفات. قد تعالج هذه الخدمات معلومات تقنية مثل عنوان الإنترنت ووقت الطلب وسجلات الأخطاء لتشغيل الخدمة وحمايتها. تتولى Google تسجيل الدخول عبرها عند اختيارك ذلك. إذا استخدمت الإدارة أداة إعداد الدروس الاختيارية من OpenAI، تُرسل مواصفات الدرس إليها. تمر مراسلات البريد عبر مزوّدي البريد وتشمل عنوانك ورسالتك ومرفقاتك.'],
  ['security', 'Security and retention', 'الحماية ومدة الاحتفاظ',
    'We use sign-in checks, access roles and database policies to restrict access. No online system can guarantee complete security. Account and learning records persist across sessions to support study, review and account administration. There is no published fixed retention period. Logs and backup copies may follow separate retention schedules. Closing a tab or signing out does not delete your account.',
    'نستخدم التحقق من الهوية والأدوار وسياسات قاعدة البيانات لتقييد الوصول. لا يمكن ضمان أمان كامل لأي نظام عبر الإنترنت. تبقى بيانات الحساب والتعلّم بين الجلسات لدعم الدراسة والمراجعة وإدارة الحساب. لا توجد مدة احتفاظ ثابتة منشورة، وقد تختلف مدد الاحتفاظ بالسجلات التقنية والنسخ الاحتياطية. إغلاق الصفحة أو تسجيل الخروج لا يحذف حسابك.'],
  ['requests', 'Access, correction and deletion', 'الاطّلاع والتصحيح والحذف',
    'To request a copy, correction or deletion of your data or account, email us from your registered address and describe the request. We may need to confirm your identity and clarify which records are involved. Deletion requests are reviewed individually. Do not send passwords, sign-in codes or identity documents in the first message.',
    'لطلب نسخة من بياناتك أو تصحيحها أو حذفها أو حذف حسابك، راسلنا من بريد الحساب ووضّح طلبك. قد نحتاج إلى التحقق من هويتك وتحديد السجلات المعنية. نراجع طلبات الحذف كلًا على حدة. لا ترسل كلمات المرور أو رموز الدخول أو وثائق الهوية في رسالتك الأولى.'],
]
const terms: Section[] = [
  ['account', 'Eligibility and accounts', 'الأهلية والحسابات',
    'Use TestCraft only if you can accept these terms under the rules that apply where you live. If you need a parent’s or guardian’s permission, obtain it before registering. Provide accurate account information, protect your login details and contact us if someone else gains access.',
    'استخدم TestCraft إذا كنت مؤهلًا لقبول هذه الشروط وفق القواعد المطبّقة في مكان إقامتك. إذا احتجت إلى موافقة وليّ الأمر، فاحصل عليها قبل التسجيل. قدّم معلومات حساب صحيحة واحمِ بيانات الدخول وأبلغنا إذا وصل شخص آخر إلى حسابك.'],
  ['use', 'Responsible practice', 'التدريب المسؤول',
    'Practice only in the exercises provided or on systems you have permission to test. Do not disrupt the service, bypass access controls, collect other people’s information, send spam or upload harmful or confidential material. A testing lesson does not give permission to test TestCraft infrastructure or a third-party service.',
    'تدرّب داخل التمارين المخصّصة أو على أنظمة لديك إذن باختبارها. يُمنع تعطيل الخدمة أو تجاوز الصلاحيات أو جمع بيانات الآخرين أو إرسال رسائل مزعجة أو رفع مواد ضارة أو سرية. دراسة الاختبار لا تمنحك إذنًا باختبار البنية التقنية للمنصة أو خدمات الآخرين.'],
  ['content', 'Learning materials and your work', 'المواد التعليمية وأعمالك',
    'You may use lessons, examples and exercises for personal learning. Respect the rights of TestCraft and other rights holders. Do not republish, sell or distribute the material or question bank without permission unless the law allows it. Submit only work you have the right to share. You allow us to store, display and review your submissions to provide the learning service.',
    'يمكنك استخدام الدروس والأمثلة والتمارين لتعلّمك الشخصي. احترم حقوق TestCraft وأصحاب الحقوق الآخرين. لا تُعد نشر المواد أو بنك الأسئلة أو بيعها أو توزيعها دون إذن إلا إذا أجاز القانون ذلك. أرسل أعمالًا تملك حق مشاركتها، وتسمح لنا بتخزينها وعرضها ومراجعتها لتقديم الخدمة التعليمية.'],
  ['integrity', 'Assessment integrity', 'نزاهة التقييمات',
    'Complete the required lessons and submit your own answers. Follow each task’s instructions about permitted help. Do not impersonate a learner, circulate answer keys, fabricate evidence or manipulate attempts, scores, completion or badges. A result with pending tasks can change after manual review.',
    'أكمل الدروس المطلوبة وقدّم إجاباتك بنفسك. التزم بتعليمات كل مهمة بشأن المساعدة المسموح بها. يُمنع انتحال هوية متعلّم أو تداول مفاتيح الإجابات أو اختلاق الأدلة أو التلاعب بالمحاولات والدرجات والإكمال والشارات. قد تتغيّر النتيجة بعد المراجعة اليدوية للمهام المعلّقة.'],
  ['access', 'Suspension and account closure', 'تعليق الوصول وإغلاق الحساب',
    'Access may be restricted, suspended or ended for misuse, breaches of these terms or protection of users and the service. Contact us to ask for a review or to request account closure. Our Privacy Policy explains how to request deletion of personal data.',
    'قد نقيّد الوصول أو نعلّقه أو ننهيه عند إساءة الاستخدام أو مخالفة الشروط أو لحماية المستخدمين والخدمة. راسلنا لطلب مراجعة القرار أو إغلاق حسابك. توضّح سياسة الخصوصية كيفية طلب حذف بياناتك الشخصية.'],
  ['availability', 'Changes and availability', 'التغييرات وتوفّر الخدمة',
    'We may update the curriculum, assessments, features and these terms. Check the revision date on this page. Maintenance or technical problems may interrupt access. Keep your own copy of original work you need.',
    'قد نحدّث المنهج والتقييمات والميزات وهذه الشروط. راجع تاريخ التحديث في هذه الصفحة. قد تتوقف الخدمة مؤقتًا للصيانة أو بسبب مشكلات تقنية. احتفظ بنسخة من أعمالك الأصلية التي تحتاج إليها.'],
  ['education', 'What results mean', 'معنى النتائج',
    'Examples simplify real situations and may contain errors. Check current documentation and project requirements before using them at work. Scores and badges describe activity on TestCraft. They do not confer an accredited qualification or guarantee employment.',
    'تُبسّط الأمثلة مواقف واقعية وقد تحتوي على أخطاء. راجع التوثيق الحالي ومتطلبات مشروعك قبل تطبيقها في العمل. تعبّر الدرجات والشارات عن نشاطك داخل TestCraft ولا تمنح مؤهلًا معتمدًا أو تضمن الحصول على وظيفة.'],
]

function documentFor(locale: Locale, sections: Section[]): LegalDocument {
  const ar = locale === 'ar'
  return {
    updatedAt: ar ? '٢٣ ديسمبر ٢٠٢٦' : '23 December 2026',
    sections: sections.map(([id, enTitle, arTitle, en, arabic]) => ({
      id, title: ar ? arTitle : enTitle, body: [ar ? arabic : en],
    })),
    disclaimer: ar ? 'لديك سؤال أو طلب بخصوص هذه الصفحة؟ راسل مؤسّس المنصة.' : 'Questions or requests about this page? Email the founder.',
  }
}

export const legalContent = {
  en: { privacy: documentFor('en', privacy), terms: documentFor('en', terms) },
  ar: { privacy: documentFor('ar', privacy), terms: documentFor('ar', terms) },
}
