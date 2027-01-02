// The line that tells a signed-in person where their work actually is.
//
// It appears only when something is not settled: work from before the account
// waiting for a yes or a no, an upload that has not landed, or two copies that
// disagree. A workspace in step shows nothing at all.

import { t as tr, tf } from '../i18n'
import { Check, CloudOff, HardDriveDownload, RefreshCw, TriangleAlert } from 'lucide-react'
import { formatWhen } from '../data/content'
import { useBrandData } from '../features/brand/store'

export function SyncBar() {
  const store = useBrandData()
  const { sync } = store

  // A finished move says so once, then gets out of the way.
  if (sync.flash) {
    return (
      <div className="sync-bar is-done" role="status">
        <span className="sync-bar-icon"><Check size={16} /></span>
        <div className="sync-bar-copy"><p>{sync.flash}</p></div>
      </div>
    )
  }

  if (sync.status === 'guest' || sync.status === 'synced' || sync.status === 'saving' || sync.status === 'loading') {
    return null
  }

  if (sync.status === 'import') {
    const pieces = sync.importCandidate?.pieces ?? 0
    const when = formatWhen(sync.importCandidate?.savedAt ?? undefined)
    const what = pieces > 0
      ? `${pieces} ${pieces === 1 ? 'منشور' : 'منشورات'} وملف العلامة، آخر حفظ ${when}.`
      : `ملف العلامة وما كتبته قبل إنشاء الحساب، آخر حفظ ${when}.`
    return (
      <div className="sync-bar" role="status">
        <span className="sync-bar-icon"><HardDriveDownload size={16} /></span>
        <div className="sync-bar-copy">
          <strong>{sync.dismissed ? 'شغلك السابق لم يُنقل إلى حسابك بعد' : 'لديك شغل محفوظ على هذا الجهاز من قبل الحساب'}</strong>
          <p>{what} نقله إلى حسابك يحفظه على السيرفر ويفتحه من أي جهاز. النسخة الحالية على الجهاز تبقى كما هي حتى توافق.</p>
        </div>
        <div className="sync-bar-actions">
          <button className="button button-primary button-small" onClick={store.syncAcceptImport}>{tr('انقل شغلي إلى الحساب')}</button>
          {!sync.dismissed && (
            <button className="button button-outline button-small" onClick={store.syncDeclineImport}>{tr('ليس الآن')}</button>
          )}
        </div>
      </div>
    )
  }

  if (sync.status === 'conflict') {
    const rawWhen = formatWhen(sync.conflict?.savedAt ?? undefined)
    const when = rawWhen && rawWhen !== '—' ? rawWhen : ''
    const who = sync.conflict?.updatedBy ? ` ${tr('بواسطة')} ${sync.conflict.updatedBy}` : ''
    const stamp = when ? `، ${when}${who}` : ''
    return (
      <div className="sync-bar is-alert" role="status">
        <span className="sync-bar-icon"><TriangleAlert size={16} /></span>
        <div className="sync-bar-copy">
          <strong>{tr('هناك نسخة أحدث على السيرفر')}</strong>
          <p>{tf('حُفظت نسخة على السيرفر بعد نسختك{stamp}. نسختك على هذا الجهاز محفوظة. اختر أي النسختين تفتح، والأخرى تبقى في أرشيف المساحة.', { stamp })}</p>
        </div>
        <div className="sync-bar-actions">
          <button className="button button-outline button-small" onClick={store.syncTakeServer}>{tr('افتح نسخة السيرفر')}</button>
          <button className="button button-primary button-small" onClick={store.syncKeepMine}>{tr('ارفع نسختي')}</button>
        </div>
      </div>
    )
  }

  if (sync.status === 'blocked') {
    return (
      <div className="sync-bar is-alert" role="status">
        <span className="sync-bar-icon"><TriangleAlert size={16} /></span>
        <div className="sync-bar-copy">
          <strong>{tr('لم نفتح نسخة السيرفر')}</strong>
          <p>{sync.message ?? 'نسخة السيرفر محفوظة بإصدار أحدث من هذا التطبيق. حدّث الصفحة قبل أن تكتب فوقها.'}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="sync-bar is-quiet" role="status">
      <span className="sync-bar-icon"><CloudOff size={16} /></span>
      <div className="sync-bar-copy">
        <strong>{tr('غير متزامن')}</strong>
        <p>{sync.message ?? 'تعذّر الوصول إلى السيرفر.'} التغييرات محفوظة على هذا الجهاز، وسنرفعها حين يعود الاتصال.</p>
      </div>
      <div className="sync-bar-actions">
        <button className="button button-outline button-small" onClick={store.syncRetry}>
          <RefreshCw size={13} />{tr('إعادة المحاولة')}</button>
      </div>
    </div>
  )
}
