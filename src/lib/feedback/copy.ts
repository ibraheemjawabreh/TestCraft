import type { Locale } from '@/i18n/config'
import type { FeedbackCategory, FeedbackPriority, FeedbackStatus } from './model'

export function feedbackCopy(locale: Locale) {
  const ar = locale === 'ar'

  const categories: Record<FeedbackCategory, { label: string; hint: string }> = {
    technical_issue: {
      label: ar ? 'مشكلة تقنية' : 'Technical Issue',
      hint: ar
        ? 'أعطال في الصفحات أو التنقّل أو الأداء أو العرض.'
        : 'Page errors, broken navigation, layout issues, or performance glitches.',
    },
    content_error: {
      label: ar ? 'خطأ في المحتوى' : 'Content Error',
      hint: ar
        ? 'خطأ علمي أو لغوي أو تنسيقي في درس أو مسار تعلّمي.'
        : 'Incorrect explanation, translation issue, or formatting mistake in a lesson.',
    },
    assessment_issue: {
      label: ar ? 'مشكلة في التقييم' : 'Assessment Issue',
      hint: ar
        ? 'مشكلة في فتح التقييم أو صياغة السؤال أو عرض النتيجة.'
        : 'Issue opening an assessment, unclear question wording, or result display.',
    },
    feature_suggestion: {
      label: ar ? 'اقتراح ميزة' : 'Feature Suggestion',
      hint: ar
        ? 'فكرة لتحسين تجربة التعلّم أو إضافة أداة مفيدة.'
        : 'An idea to improve the learning experience or add a helpful capability.',
    },
    general_feedback: {
      label: ar ? 'ملاحظة عامة' : 'General Feedback',
      hint: ar
        ? 'انطباع عام حول المنصة أو سؤال لا يندرج تحت التصنيفات السابقة.'
        : 'Overall impressions or feedback that does not fit the other categories.',
    },
  }

  const statuses: Record<FeedbackStatus, string> = {
    submitted: ar ? 'مُرسَلة' : 'Submitted',
    in_review: ar ? 'قيد المراجعة' : 'In Review',
    in_progress: ar ? 'قيد المعالجة' : 'In Progress',
    resolved: ar ? 'تم الحل' : 'Resolved',
    closed: ar ? 'مغلقة' : 'Closed',
  }

  const priorities: Record<FeedbackPriority, string> = {
    low: ar ? 'منخفضة' : 'Low',
    medium: ar ? 'متوسطة' : 'Medium',
    high: ar ? 'عالية' : 'High',
    critical: ar ? 'حرجة' : 'Critical',
  }

  const events: Record<string, string> = {
    submitted: ar ? 'تم إرسال الملاحظة' : 'Submitted',
    status_changed: ar ? 'تغيير الحالة' : 'Status changed',
    priority_changed: ar ? 'تغيير الأولوية' : 'Priority changed',
    public_response_updated: ar ? 'تحديث الرد المعلن للمستخدم' : 'Public response updated',
    internal_note_added: ar ? 'إضافة ملاحظة إدارية داخلية' : 'Internal note added',
  }

  return {
    categories,
    statuses,
    priorities,
    events,
    title: ar ? 'إرسال ملاحظة أو بلاغ' : 'Send Feedback',
    subtitle: ar
      ? 'ساعدنا على تحسين TestCraft بإبلاغنا عن المشكلات التقنية أو أخطاء المحتوى والتقييمات أو مشاركة اقتراحاتك، وتابع حالة بلاغاتك.'
      : 'Help improve TestCraft by reporting platform issues, content or assessment errors, or sharing suggestions, and track your submissions.',
    myFeedback: ar ? 'ملاحظاتي المرسلة' : 'My Feedback',
    myFeedbackEmpty: ar
      ? 'لم ترسل أي ملاحظات بعد. يمكنك استخدام النموذج أعلاه لإرسال أول ملاحظة.'
      : 'You have not submitted any feedback yet. Use the form above to send your first report.',
    category: ar ? 'التصنيف' : 'Category',
    subject: ar ? 'العنوان' : 'Subject',
    subjectPlaceholder: ar
      ? 'ملخص مختصر للمشكلة أو الاقتراح (4–160 حرفًا)'
      : 'Short summary of the issue or suggestion (4–160 chars)',
    description: ar ? 'الوصف التفصيلي' : 'Description',
    descriptionPlaceholder: ar
      ? 'اشرح ما لاحظته بوضوح، أو التغيير الذي تقترحه (10 أحرف على الأقل).'
      : 'Describe what happened clearly, or explain your suggestion (at least 10 characters).',
    steps: ar ? 'خطوات إعادة التكرار (اختياري)' : 'Steps to reproduce (optional)',
    stepsPlaceholder: ar
      ? '1. افتح الصفحة...\n2. اضغط على...\n3. النتيجة المتوقعة مقابل الفعلية...'
      : '1. Open page...\n2. Click...\n3. Expected vs. actual result...',
    pageReference: ar ? 'مرجع الصفحة أو الدرس (اختياري)' : 'Page or lesson reference (optional)',
    pageReferencePlaceholder: ar
      ? 'مثال: /ar/academy/lessons/... أو اسم الدرس'
      : 'e.g., /en/academy/lessons/... or lesson title',
    contextTitle: ar ? 'السياق التقني الملتقط تلقائيًا' : 'Captured technical context',
    contextPrivacyNote: ar
      ? 'نرفق مسار الصفحة دون معاملات الرابط واللغة ونوع المتصفح والنظام وتاريخ الإرسال والإصدار إن توفّر. لا تُدرج كلمات مرور أو رموز جلسات أو إجابات تقييم في النص أو الروابط.'
      : 'We attach the page path without query parameters, language, browser and OS summary, submission date and version if available. Keep passwords, session tokens and assessment answers out of text and links.',
    currentPage: ar ? 'الصفحة' : 'Page',
    appVersion: ar ? 'الإصدار' : 'Version',
    browser: ar ? 'المتصفح' : 'Browser',
    submit: ar ? 'إرسال الملاحظة' : 'Submit Feedback',
    submitting: ar ? 'جارٍ الإرسال…' : 'Submitting…',
    submittedSuccess: ar
      ? 'تم استلام ملاحظتك بنجاح وستظهر حالتها في قائمة «ملاحظاتي المرسلة».'
      : 'Your feedback has been received. You can track its status in My Feedback below.',
    publicResponse: ar ? 'رد الإدارة' : 'Administrator Response',
    respondedAt: ar ? 'تاريخ الرد' : 'Responded',
    submittedAt: ar ? 'تاريخ الإرسال' : 'Submitted',
    errors: {
      validation: ar
        ? 'يرجى التحقّق من الحقول المطلوبة (العنوان 4 أحرف على الأقل والوصف 10 أحرف على الأقل).'
        : 'Please check the required fields (subject at least 4 characters, description at least 10 characters).',
      duplicate: ar
        ? 'تم إرسال هذه الملاحظة نفسها مؤخرًا. تحقّق من قائمة ملاحظاتك أدناه.'
        : 'This exact feedback was already submitted recently. Check My Feedback below.',
      rate_limited: ar
        ? 'وصلت إلى الحد المسموح به مؤقتًا لإرسال الملاحظات (5 في الساعة و20 خلال 24 ساعة). يرجى الانتظار قليلًا قبل المحاولة مجددًا.'
        : 'You have reached the temporary feedback submission limit (5 per hour and 20 per 24 hours). Please wait a little before sending another.',
      setup_required: ar
        ? 'نظام الملاحظات غير مفعّل في قاعدة البيانات بعد. يلزم تطبيق ترحيل قاعدة البيانات.'
        : 'The feedback database migration has not been applied yet.',
      generic: ar
        ? 'تعذّر إتمام الطلب حاليًا. حاول مجددًا بعد لحظات.'
        : 'Could not complete the request right now. Please try again.',
    },
    admin: {
      title: ar ? 'الملاحظات والبلاغات' : 'Feedback & Issue Reports',
      subtitle: ar
        ? 'متابعة بلاغات المستخدمين حول المنصة والمحتوى والتقييمات والاقتراحات (منفصلة عن تمارين الأخطاء التعليمية).'
        : 'Triage user-submitted platform issues, content errors, assessment issues, and suggestions (separate from educational bug-report exercises).',
      summaryUnresolved: ar ? 'غير محلولة' : 'Unresolved',
      summarySubmitted: ar ? 'جديدة' : 'Submitted',
      summaryInReview: ar ? 'قيد المراجعة' : 'In Review',
      summaryInProgress: ar ? 'قيد المعالجة' : 'In Progress',
      searchPlaceholder: ar ? 'العنوان أو الوصف أو المستخدم أو الصفحة' : 'Subject, description, user, or page',
      allCategories: ar ? 'كل التصنيفات' : 'All categories',
      allStatuses: ar ? 'كل الحالات' : 'All statuses',
      unresolvedOnly: ar ? 'غير المحلولة فقط' : 'Unresolved only',
      allPriorities: ar ? 'كل الأولويات' : 'All priorities',
      dateFrom: ar ? 'من تاريخ' : 'From date',
      dateTo: ar ? 'إلى تاريخ' : 'To date',
      apply: ar ? 'تطبيق' : 'Apply',
      reset: ar ? 'إعادة ضبط' : 'Reset',
      empty: ar ? 'لا توجد ملاحظات مطابقة للفلاتر المحددة.' : 'No feedback submissions match these filters.',
      reporter: ar ? 'المرسِل' : 'Reporter',
      priority: ar ? 'الأولوية' : 'Priority',
      status: ar ? 'الحالة' : 'Status',
      internalNotes: ar ? 'ملاحظات الإدارة الداخلية (خاصة)' : 'Internal Administrator Notes (Private)',
      internalNotesHint: ar
        ? 'لا تظهر هذه الملاحظات أبدًا للمستخدم صاحب البلاغ وتخضع لصلاحيات الإدارة فقط.'
        : 'These notes are strictly private to administrators and are never exposed to the submitting user.',
      addInternalNote: ar ? 'إضافة ملاحظة داخلية (اختياري)' : 'Add internal note (optional)',
      publicResponseTitle: ar ? 'الرد المعلن للمستخدم' : 'Public Administrator Response',
      publicResponseHint: ar
        ? 'يظهر هذا الرد مباشرة للمستخدم في صفحة «ملاحظاتي المرسلة».'
        : 'Visible directly to the submitting user on their My Feedback page.',
      saveChanges: ar ? 'حفظ التحديثات' : 'Save Updates',
      saving: ar ? 'جارٍ الحفظ…' : 'Saving…',
      saved: ar ? 'تم حفظ التحديثات وتسجيل السجل.' : 'Changes saved and recorded in audit history.',
      history: ar ? 'سجل تغييرات الحالة والإجراءات' : 'Status & Action Audit History',
      backToList: ar ? 'العودة إلى قائمة الملاحظات' : 'Back to Feedback list',
      openDetails: ar ? 'عرض التفاصيل والإدارة' : 'Review & manage',
      noNotes: ar ? 'لا توجد ملاحظات داخلية بعد.' : 'No internal notes yet.',
      noPublicResponse: ar ? 'لا يوجد رد معلن بعد.' : 'No public response yet.',
      hasPublicReply: ar ? 'تم الرد' : 'Replied',
      notesCount: ar ? 'ملاحظات داخلية' : 'internal notes',
    },
  }
}
