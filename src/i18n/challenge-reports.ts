import type { Locale } from './config'

export function challengeReportsCopy(locale: Locale) {
  return locale === 'ar' ? {
    myReports: 'تقاريري لهذا التحدّي', noReports: 'ستظهر تقاريرك وتعليقات المراجع هنا.',
    reportArchive: 'أرشيف التقارير', viewReport: 'عرض التقرير', closeReport: 'العودة إلى التقارير',
    feedback: 'ملاحظات المراجع', noFeedback: 'لم تُضف ملاحظات إلى هذا التقرير.',
    pending: 'بانتظار المراجعة', reviewed: 'تمت المراجعة', rejected: 'مرفوض', unknown: 'الحالة غير متاحة',
    validBug: 'خطأ مؤكّد', duplicate: 'تقرير مكرّر', notBug: 'ليس خطأً', improvement: 'يحتاج إلى تحسين',
    attempt: 'المحاولة المرتبطة', noAttempt: 'تقرير قديم بلا محاولة مرتبطة', sent: 'أُرسل في', reviewedOn: 'تمت المراجعة في',
    status: 'حالة التقرير', attemptFeedback: 'ملاحظات مراجعة المحاولة',
    ready: 'جاهز للبدء', lockedStatus: 'متطلبات غير مكتملة', started: 'قيد التنفيذ', submitted: 'أُرسلت للمراجعة',
    reviewing: 'قيد المراجعة', approved: 'محاولة مقبولة', attemptRejected: 'محاولة مرفوضة',
    completed: 'اكتمل التحدّي', earned: 'نقاط الخبرة المكتسبة',
    start: 'ابدأ المحاولة', resume: 'تابع المحاولة', newAttempt: 'ابدأ محاولة جديدة',
    workspace: 'مساحة الاختبار', startHint: 'افتح مساحة الاختبار لتسجيل نتيجة ملاحظاتك في هذه المحاولة.',
    locked: 'أكمل الدروس والمتطلبات أولًا لبدء محاولة جديدة.',
    underReview: 'المراجع يعمل على هذه المحاولة. ستظهر النتيجة هنا بعد حفظ المراجعة.',
    historyReadOnly: 'التقارير المرسلة محفوظة للقراءة. تظهر المحاولة الجديدة بصورة مستقلة عن التقارير السابقة.',
    attemptClosed: 'هذه المحاولة لم تعد تستقبل التقارير. تحقّق من حالتها قبل المحاولة مجددًا.',
    setupRequired: 'إرسال التقارير غير متاح حاليًا. راجع مسؤول المنصّة.',
    invalidReport: 'راجع الحقول المطلوبة قبل الإرسال.',
    environmentMin: 'اذكر بيئة الاختبار بثلاثة أحرف على الأقل.',
    environmentMax: 'اكتب وصفًا لبيئة الاختبار لا يتجاوز 500 حرف.',
    evidenceInvalid: 'أدخل رابطًا صالحًا يبدأ بـ HTTPS أو HTTP.',
    reportUnavailable: 'هذا التقرير غير متاح.', previous: 'السابق', next: 'التالي', page: 'صفحة',
  } : {
    myReports: 'My Bug Reports', noReports: 'Your reports and reviewer feedback will appear here.',
    reportArchive: 'Report archive', viewReport: 'View report', closeReport: 'Back to reports',
    feedback: 'Reviewer feedback', noFeedback: 'No comments were added to this report.',
    pending: 'Pending review', reviewed: 'Reviewed', rejected: 'Rejected', unknown: 'Status unavailable',
    validBug: 'Confirmed bug', duplicate: 'Duplicate report', notBug: 'Not a bug', improvement: 'Needs improvement',
    attempt: 'Related attempt', noAttempt: 'Historical report without a linked attempt', sent: 'Submitted', reviewedOn: 'Reviewed on',
    status: 'Report status', attemptFeedback: 'Attempt review feedback',
    ready: 'Ready to start', lockedStatus: 'Prerequisites incomplete', started: 'In progress', submitted: 'Submitted for review',
    reviewing: 'Under review', approved: 'Attempt approved', attemptRejected: 'Attempt rejected',
    completed: 'Challenge completed', earned: 'XP earned',
    start: 'Start attempt', resume: 'Continue attempt', newAttempt: 'Start a new attempt',
    workspace: 'Testing workspace', startHint: 'Open the workspace to test the application and file reports for this attempt.',
    locked: 'Complete the lessons and prerequisites before starting a new attempt.',
    underReview: 'A reviewer is working on this attempt. The result will appear here after the review is saved.',
    historyReadOnly: 'Submitted reports are available to read. A new attempt keeps its reports separate from earlier submissions.',
    attemptClosed: 'This attempt is no longer accepting reports. Check its status before trying again.',
    setupRequired: 'Report submission is temporarily unavailable. Contact the platform administrator.',
    invalidReport: 'Check the required fields before submitting.',
    environmentMin: 'Describe the testing environment in at least 3 characters.',
    environmentMax: 'Keep the environment description within 500 characters.',
    evidenceInvalid: 'Enter a valid HTTP or HTTPS link.',
    reportUnavailable: 'This report is unavailable.', previous: 'Previous', next: 'Next', page: 'Page',
  }
}

export function attemptStatusLabel(status: string | null | undefined, locale: Locale) {
  const t = challengeReportsCopy(locale)
  switch (status) {
    case 'started': return t.started
    case 'submitted': return t.submitted
    case 'reviewing': return t.reviewing
    case 'approved': return t.approved
    case 'rejected': return t.attemptRejected
    default: return status ? t.unknown : t.ready
  }
}
