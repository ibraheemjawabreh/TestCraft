import type { Locale } from '@/i18n/config'

const MESSAGES: Record<string, { en: string; ar: string }> = {
  not_found: {
    en: 'No active account found with that email address.',
    ar: 'لم يُعثر على حساب نشط بهذا البريد الإلكتروني.',
  },
  owner: {
    en: 'Owner accounts are permanently protected and cannot be designated as test accounts.',
    ar: 'حساب المالك محمي بشكل دائم ولا يمكن تعيينه كحساب اختبار.',
  },
  admin: {
    en: 'Administrator accounts are protected and cannot be designated as test accounts.',
    ar: 'حسابات المديرين محمية ولا يمكن تعيينها كحسابات اختبار.',
  },
  former_admin: {
    en: 'Accounts with past administrator or owner privileges remain permanently protected.',
    ar: 'الحسابات التي حملت صلاحية مدير أو مالك سابقاً تبقى محمية بشكل دائم.',
  },
  invited: {
    en: 'Invited accounts cannot be designated as test accounts.',
    ar: 'الحسابات المدعوة للإدارة لا يمكن تعيينها كحسابات اختبار.',
  },
  sso: {
    en: 'Enterprise SSO/SCIM accounts cannot be designated as test accounts.',
    ar: 'حسابات الدخول المؤسسي SSO/SCIM لا يمكن تعيينها كحسابات اختبار.',
  },
  already_designated: {
    en: 'This account is already designated as a test account.',
    ar: 'هذا الحساب معيّن بالفعل كحساب اختبار.',
  },
  unverified: {
    en: 'Email address must be verified before designating as a test account.',
    ar: 'يجب توثيق البريد الإلكتروني قبل تعيين الحساب كحساب اختبار.',
  },
  confirmation_required: {
    en: 'Type TEST exactly to confirm test-account designation.',
    ar: 'اكتب TEST بالضبط لتأكيد تعيين حساب الاختبار.',
  },
  forbidden: {
    en: 'Only the Owner can designate test accounts.',
    ar: 'المالك فقط يمكنه تعيين حسابات الاختبار.',
  },
  unavailable: {
    en: 'Could not verify test-account eligibility. Check database migrations and service configuration.',
    ar: 'تعذّر التحقق من أهلية حساب الاختبار. تأكد من تطبيق الترحيلات وإعدادات الخدمة.',
  },
  protected: {
    en: 'This account is currently blocked by database eligibility rules (for example, OAuth identity or privilege history). Ensure migration 20261215143000_qa_oauth_and_reasons.sql is applied.',
    ar: 'هذا الحساب محجوب بقواعد الأهلية الحالية في قاعدة البيانات (مثل تسجيل الدخول عبر Google أو سجل الصلاحيات). تأكد من تطبيق الترحيل 20261215143000_qa_oauth_and_reasons.sql.',
  },
}

/**
 * Returns a localized, human-readable explanation for why an account cannot be designated as a Test Account.
 */
export function testDesignationReason(reason: string | undefined | null, locale: Locale): string {
  const key = reason && reason in MESSAGES ? reason : 'protected'
  return locale === 'ar' ? MESSAGES[key].ar : MESSAGES[key].en
}
