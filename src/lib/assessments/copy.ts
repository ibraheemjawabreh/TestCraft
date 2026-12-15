import type { TaskType } from './model'
import type { Locale } from '@/i18n/config'

const names: Record<TaskType, [string, string]> = {
  single: ['Single choice', 'اختيار واحد'], multiple: ['Multiple answers', 'إجابات متعددة'], boolean: ['True / False', 'صح أو خطأ'],
  matching: ['Matching', 'مطابقة'], ordering: ['Ordering', 'ترتيب'], blank: ['Fill in the blank', 'ملء الفراغ'],
  categorization: ['Categorization', 'تصنيف'], mistake: ['Find the mistake', 'اكتشف الخطأ'], scenario: ['Scenario', 'سيناريو'],
  bug_report: ['Fix a bug report', 'تحسين تقرير خطأ'], test_cases: ['Write test cases', 'كتابة حالات اختبار'],
  analysis: ['Open scenario analysis', 'تحليل سيناريو مفتوح'], short: ['Short answer', 'إجابة قصيرة'],
  web: ['Interactive web testing', 'اختبار ويب تفاعلي'], api: ['API testing playground', 'مختبر اختبار API'],
}
export const taskName = (kind: TaskType, locale: Locale) => names[kind][locale === 'ar' ? 1 : 0]
export const language = (locale: Locale) => (en: string, ar: string) => locale === 'ar' ? ar : en

export function assessmentError(code: string, locale: Locale, audience: 'admin' | 'student' = 'student') {
  const t = language(locale)
  if (code === 'service-config-required') {
    return audience === 'admin'
      ? t(
        'Configure NEXT_PUBLIC_SUPABASE_URL and the private SUPABASE_SERVICE_ROLE_KEY on the application server, then restart the application.',
        'اضبط NEXT_PUBLIC_SUPABASE_URL ومفتاح الخادم السري SUPABASE_SERVICE_ROLE_KEY في إعدادات التطبيق، ثم أعد تشغيله.',
      )
      : t('Assessments are temporarily unavailable. Contact an administrator.', 'التقييمات غير متاحة مؤقتًا. تواصل مع الإدارة.')
  }
  const messages: Record<string, string> = {
    'setup-required': t('The assessment database migration is required.', 'يلزم تطبيق ترحيل قاعدة بيانات التقييمات.'),
    'not-found': t('This assessment or result is unavailable.', 'هذا التقييم أو نتيجته غير متاحة.'),
    'coverage-changed': t('Lessons changed. Reload the studio and review coverage.', 'تغيّرت الدروس. أعد تحميل الاستوديو وراجع التغطية.'),
    'conflict': t('This version changed. Reload before trying again.', 'تغيّرت النسخة. أعد التحميل قبل المحاولة.'),
    'duplicates': t('Review the matches and explain any approved progression.', 'راجع التشابهات ووضّح سبب اعتماد التدرّج.'),
    'empty': t('Add at least one task before publishing.', 'أضف مهمة واحدة على الأقل قبل النشر.'),
    'not-published': t('This assessment has no active published version.', 'لا توجد نسخة منشورة نشطة لهذا التقييم.'),
    'invalid-withdrawal': t('Enter a reason for withdrawing this version.', 'اكتب سبب سحب هذه النسخة.'),
    'rate-limit': t('Please wait one minute before submitting again.', 'انتظر دقيقة قبل الإرسال مرة أخرى.'),
    'invalid-review': t('Check the score, status and feedback.', 'تحقّق من الدرجة والحالة والملاحظات.'),
    'Validation failed': t('Check the highlighted fields or import items.', 'تحقّق من الحقول أو العناصر المحدّدة.'),
  }
  return messages[code] ?? t('The request could not be completed.', 'تعذّر إتمام الطلب.')
}

