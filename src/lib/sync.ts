// The server copy of the workspace: pulling it, pushing it back, and the rules
// that decide which copy wins.
//
// The screen always renders from the browser's own copy, so nothing here can
// take the tool offline. Three facts drive every decision, and all three live
// on this device:
//   * `siyaq.workspace` — the cached workspace, the same envelope the server keeps;
//   * the sync meta — which revision this cache was last in step with, and
//     whether anything was written here that the server has not seen;
//   * the session — with no session there is no sync, and the guest path is
//     exactly what it was before accounts existed.
//
// A push never happens on every keystroke: it waits until the work settles, and
// a failed push leaves the work on disk with a line on screen and a retry.

import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, apiCall, messageFor } from './api'
import {
  backupLocalRaw,
  hasUserWork,
  piecesIn,
  readEnvelope,
  readOwner,
  seedShape,
  shapeFromEnvelope,
  writeOwner,
  type Envelope,
  type StoredShape,
} from '../features/content/persist'

export type SyncStatus =
  | 'guest'      // no session: local only, exactly as before accounts
  | 'loading'    // first pull in flight, nothing to show yet
  | 'synced'     // the server has this workspace
  | 'saving'     // a push is in flight
  | 'unsynced'   // the work is on this device and the push has not landed
  | 'conflict'   // someone else wrote after us; the person picks
  | 'import'     // work from before the account, waiting for a yes or a no
  | 'blocked'    // the server copy cannot be read by this build

export interface RemoteDoc {
  workspaceId: string
  rev: number
  savedAt: string | null
  updatedBy: string | null
  data: unknown
  /** الباقة المفعّلة على السيرفر: الأدمن بيفعّلها، والتطبيق بيعرضها وبيقيّد بيها. */
  plan?: string | null
  /** حد المنشورات المخصص لمساحة (تعويض/ديمو)، ووقت تصفير الشهر. null = مفيش استثناء. */
  postsLimit?: number | null
  postsResetAt?: string | null
}

export interface SyncMeta {
  workspaceId: string
  rev: number
  dirty: boolean
  at: string
}

export interface ConflictInfo {
  rev: number
  savedAt: string | null
  updatedBy: string | null
  data: unknown
}

export interface SyncInfo {
  status: SyncStatus
  rev: number
  savedAt: string | null
  updatedBy: string | null
  message: string | null
  // One line shown once, right after something was moved or chosen.
  flash: string | null
  dismissed: boolean
  importCandidate: { pieces: number; savedAt: string | null } | null
  conflict: ConflictInfo | null
}

const META_KEY = 'siyaq.workspace.sync.v1'
const PUSH_DELAY = 5000
const RETRY_DELAY = 20000

/* ---------------------------------- meta ---------------------------------- */

export function readMeta(workspaceId: string): SyncMeta | null {
  try {
    const all = JSON.parse(localStorage.getItem(META_KEY) || '{}') as Record<string, SyncMeta>
    const meta = all[workspaceId]
    if (!meta || typeof meta.rev !== 'number') return null
    return { workspaceId, rev: meta.rev, dirty: !!meta.dirty, at: String(meta.at || '') }
  } catch {
    return null
  }
}

export function writeMeta(meta: SyncMeta): void {
  try {
    const all = JSON.parse(localStorage.getItem(META_KEY) || '{}') as Record<string, SyncMeta>
    all[meta.workspaceId] = meta
    localStorage.setItem(META_KEY, JSON.stringify(all))
  } catch { /* storage blocked: the next boot just asks the server again */ }
}

/* ---------------------------------- calls --------------------------------- */

export const pullWorkspace = (token: string, workspaceId: string) =>
  apiCall<RemoteDoc>('/api/workspace/pull', { workspaceId }, { token, timeoutMs: 8000 })

export const pushWorkspace = (
  token: string,
  workspaceId: string,
  baseRev: number,
  envelope: Envelope,
  reason: 'save' | 'import-local',
) =>
  apiCall<{ rev: number }>(
    '/api/workspace/push',
    {
      workspaceId,
      baseRev,
      savedAt: envelope.savedAt,
      reason,
      data: { v: envelope.v, savedAt: envelope.savedAt, data: envelope.data },
    },
    { token, timeoutMs: 25000 },
  )

/* -------------------------------- decision -------------------------------- */

export type BootDecision =
  | { kind: 'remote'; shape: StoredShape; rev: number; savedAt: string | null; updatedBy: string | null }
  /** السيرفر عنده هوية والجهاز مالوش: بنفتح نسخة السيرفر مهما كان رقم الإصدار. */
  | { kind: 'remote-rescue'; shape: StoredShape; rev: number; savedAt: string | null; updatedBy: string | null; serverFields: number }
  /** نسخة الجهاز أغنى فعلًا: بنسأل صاحبها، مفيش استبدال صامت. */
  | { kind: 'choose'; rev: number; savedAt: string | null; updatedBy: string | null }
  | { kind: 'cached'; rev: number }
  | { kind: 'empty'; rev: number }
  | { kind: 'import'; shape: StoredShape; rev: number; savedAt: string | null; pieces: number }
  | { kind: 'push-local'; rev: number }
  | { kind: 'foreign-local'; rev: number }
  | { kind: 'blocked'; rev: number }

// What to do with the two copies on first load. Kept as a pure function so the
// rule can be read on its own: the server copy wins unless this device holds
// work the server has never seen, and work from before the account is offered,
// never taken.
/** عدد حقول الهوية اللي ليها قيمة فعلية. صفر = مستند بلا هوية. */
export function identityFields(data: unknown): number {
  const shape = (data ?? null) as { fields?: unknown } | null
  const fields = shape && Array.isArray(shape.fields) ? shape.fields : []
  return fields.filter(field => {
    const value = (field as { value?: unknown } | null)?.value
    return value != null && String(value).trim() !== ''
  }).length
}

/** كل حاجة في المستند بتتعدّ: المقارنة بين النسختين بتحصل بالأرقام دي مش بالإصدار. */
export interface DocCounts {
  identity: number
  pieces: number
  versions: number
  styles: number
  markets: number
  ideas: number
  shapes: number
  docs: number
  extracts: number
  questions: number
}

export function docCounts(data: unknown): DocCounts {
  const doc = (data ?? {}) as Record<string, unknown>
  const count = (key: string) => (Array.isArray(doc[key]) ? (doc[key] as unknown[]).length : 0)
  const derived = doc.derived && typeof doc.derived === 'object' ? Object.keys(doc.derived as object).length : 0
  return {
    identity: identityFields(doc),
    pieces: count('pieces'),
    versions: count('versions'),
    styles: count('profiles'),
    markets: count('markets'),
    ideas: count('segmentIdeas'),
    shapes: derived,
    docs: count('docs'),
    extracts: count('extracts'),
    questions: count('questions'),
  }
}

// المقارنة على الشغل بتاع الشخص بس: الأسواق والأسئلة بتتزرع مع المستند نفسه
// (٤ أسواق و٧ أسئلة افتراضية)، فمقارنتهم بتخلّي أي نسخة محلية ناقصة التزرّيع
// تبان أفقر وهي مش كده.
export const COUNT_KEYS: (keyof DocCounts)[] = ['identity', 'pieces', 'versions', 'styles', 'ideas', 'shapes', 'docs', 'extracts']

/** أغنى في حاجة واحدة على الأقل، ومش أفقر في أي حاجة. */
export const strictlyRicher = (a: DocCounts, b: DocCounts): boolean =>
  COUNT_KEYS.some(key => a[key] > b[key]) && COUNT_KEYS.every(key => a[key] >= b[key])

/** أفقر في حاجة، ومش أغنى في أي حاجة. */
export const strictlyPoorer = (a: DocCounts, b: DocCounts): boolean =>
  COUNT_KEYS.some(key => a[key] < b[key]) && COUNT_KEYS.every(key => a[key] <= b[key])

export function decideBoot(remote: RemoteDoc, meta: SyncMeta | null, local: Envelope | null, owner: string | null = null): BootDecision {
  const rev = Number(remote.rev) || 1
  const mine = local && hasUserWork(local.data) ? local : null
  // A copy on this device belongs to the workspace that wrote it. Only that
  // workspace may take it; for every other account it is treated as if it were
  // not here at all. Nothing is ever uploaded into a workspace it did not come
  // from, and that includes a pending push left behind by another account.
  const owned = !!mine && !!owner && owner === remote.workspaceId
  const ownerless = !!mine && !owner

  if (remote.data == null) {
    if (!mine) return { kind: 'empty', rev }
    if (owned) return { kind: 'push-local', rev }
    // Work typed before there was an account is offered, never taken.
    if (ownerless) return { kind: 'import', shape: mine.data, rev, savedAt: null, pieces: piecesIn(mine.data) }
    return { kind: 'foreign-local', rev }
  }

  const shape = shapeFromEnvelope(remote.data)
  if (!shape) return { kind: 'blocked', rev }

  // الهوية أهم من رقم الإصدار: مستند على الجهاز بلا هوية ما يفضلش فوق مستند
  // على السيرفر فيه هوية، حتى لو رقم إصداره أعلى أو كان معلّم «عليه تغييرات».
  // الحالة دي بتفتح نسخة السيرفر، والنسخة المحلية بتتحفظ قبلها زي شريط التعارض.
  // نسخة مساحة تانية ما بتتعاملش هنا: ليها مسارها اللي بيعمل باك أب ويفتح
  // السيرفر برضه، والرسالة بتاعتها مش رسالة «هوية ناقصة».
  const serverFields = identityFields(shape)
  const ours = !owner || owner === remote.workspaceId
  if (local && ours) {
    const serverCounts = docCounts(shape)
    const localCounts = docCounts(local.data)
    // ١. هوية السيرفر موجودة وهوية الجهاز مالهاش ولا حقل بقيمة: السيرفر بيفتح،
    //    مهما كان رقم الإصدار ومهما كان الجهاز معلّم «عليه تغييرات».
    if (serverFields > 0 && localCounts.identity === 0) {
      return { kind: 'remote-rescue', shape, rev, savedAt: remote.savedAt, updatedBy: remote.updatedBy, serverFields }
    }
    // ٢. نسخة الجهاز أغنى في حاجة ومش أفقر في أي حاجة: بنسأل صاحبها بدل ما
    //    نستبدلها. ولو جهازه معلّم إن عليه تغييرات والأرقام متساوية، برضه بنسأل:
    //    الأرقام مش شايفة تعديل نص جوه حقل موجود.
    const richer = strictlyRicher(localCounts, serverCounts)
    const tieWithPending = !strictlyPoorer(localCounts, serverCounts) && !!meta && meta.dirty
    if (richer || tieWithPending) {
      return { kind: 'choose', rev, savedAt: remote.savedAt, updatedBy: remote.updatedBy }
    }
  }

  // Someone else's copy on this device is never kept over the account's own
  // copy: the screen opens on the server's shape either way.
  if (mine && !owned) {
    return { kind: 'remote', shape, rev, savedAt: remote.savedAt, updatedBy: remote.updatedBy }
  }
  // ومفيش مقارنة أرقام إصدار هنا: القرار كله من اللي في المستند نفسه.
  return { kind: 'remote', shape, rev, savedAt: remote.savedAt, updatedBy: remote.updatedBy }
}

// آخر حفظ معلّق: بيترفع قبل تبديل البراند. الهيدر بره مزوّد البيانات، فبيسأل
// هنا بدل ما يوصله الـstore.
let pendingFlush: (() => Promise<boolean>) | null = null

export const flushPending = async (): Promise<boolean> => {
  try { return pendingFlush ? await pendingFlush() : true } catch { return false }
}

/* ---------------------------------- hook ---------------------------------- */

export interface SyncOptions {
  signedIn: boolean
  token: string | null
  workspaceId: string | null
  applyShape(shape: StoredShape, savedAt: string | null): void
  /** الباقة اللي السيرفر بيقولها، عشان تفعيل الأدمن يوصل للتطبيق. */
  onPlan?(plan: string | null): void
  /** استثناء حد الشهر اللي السيرفر بيقولها، بنفس فكرة الباقة. */
  onLimits?(limit: number | null, resetAt: string | null): void
}

export interface SyncApi {
  info: SyncInfo
  booted: boolean
  markDirty(envelope: Envelope): void
  /** رفع أي حفظ معلّق فورًا (قبل تبديل البراند مثلًا). */
  flush(reason?: 'save' | 'import-local'): Promise<boolean>
  retry(): void
  acceptImport(): void
  declineImport(): void
  takeServer(): void
  keepMine(): void
}

const idle = (status: SyncStatus, rev = 1): SyncInfo => ({
  status,
  rev,
  savedAt: null,
  updatedBy: null,
  message: null,
  flash: null,
  dismissed: false,
  importCandidate: null,
  conflict: null,
})

export function useWorkspaceSync(options: SyncOptions): SyncApi {
  const { signedIn, token, workspaceId } = options

  // The callbacks change on every render; the timers must not.
  const applyRef = useRef(options.applyShape)
  applyRef.current = options.applyShape

  const [info, setInfo] = useState<SyncInfo>(() =>
    !signedIn ? idle('guest') : idle('loading', (workspaceId && readMeta(workspaceId)?.rev) || 1),
  )
  const [booted, setBooted] = useState<boolean>(() => !signedIn || !workspaceId || !!readMeta(workspaceId))

  const baseRev = useRef<number>(1)
  const envelope = useRef<Envelope | null>(null)
  const pushable = useRef(false)
  const inflight = useRef(false)
  const pushTimer = useRef<number | null>(null)
  const retryTimer = useRef<number | null>(null)

  const clearTimers = () => {
    if (pushTimer.current) { window.clearTimeout(pushTimer.current); pushTimer.current = null }
    if (retryTimer.current) { window.clearTimeout(retryTimer.current); retryTimer.current = null }
  }

  const settle = (rev: number, savedAt: string | null) => {
    if (!workspaceId) return
    writeMeta({ workspaceId, rev, dirty: false, at: new Date().toISOString() })
    setInfo(current => ({ ...current, status: 'synced', rev, savedAt, message: null, conflict: null }))
  }

  const flush = useCallback(async (reason: 'save' | 'import-local' = 'save'): Promise<boolean> => {
    if (!signedIn || !token || !workspaceId || !pushable.current || inflight.current) return false
    const payload = envelope.current
    if (!payload) return false

    inflight.current = true
    setInfo(current => ({ ...current, status: 'saving' }))

    try {
      const res = await pushWorkspace(token, workspaceId, baseRev.current, payload, reason)
      baseRev.current = res.rev
      settle(res.rev, payload.savedAt)
      return true
    } catch (err) {
      if (err instanceof ApiError && err.code === 'conflict') {
        const body = (err.body ?? {}) as { rev?: unknown; savedAt?: unknown; updatedBy?: unknown; data?: unknown }
        const rev = Number(body.rev) || baseRev.current
        pushable.current = false
        setInfo(current => ({
          ...current,
          status: 'conflict',
          message: null,
          conflict: {
            rev,
            savedAt: typeof body.savedAt === 'string' ? body.savedAt : null,
            updatedBy: typeof body.updatedBy === 'string' ? body.updatedBy : null,
            data: body.data ?? null,
          },
        }))
        return false
      }

      const code = err instanceof ApiError ? err.code : 'network'
      setInfo(current => ({ ...current, status: 'unsynced', message: messageFor(code) }))
      if (retryTimer.current) window.clearTimeout(retryTimer.current)
      retryTimer.current = window.setTimeout(() => {
        retryTimer.current = null
        if (pushable.current) void flush()
      }, RETRY_DELAY)
      return false
    } finally {
      inflight.current = false
    }
  }, [signedIn, token, workspaceId])

  const markDirty = useCallback((next: Envelope) => {
    envelope.current = next
    if (!signedIn || !token || !workspaceId || !pushable.current) return
    if (workspaceId) writeMeta({ workspaceId, rev: baseRev.current, dirty: true, at: new Date().toISOString() })
    if (pushTimer.current) window.clearTimeout(pushTimer.current)
    pushTimer.current = window.setTimeout(() => {
      pushTimer.current = null
      void flush()
    }, PUSH_DELAY)
  }, [signedIn, token, workspaceId, flush])

  // The first pull, once per session and workspace.
  useEffect(() => {
    if (!signedIn || !token || !workspaceId) {
      pushable.current = false
      setBooted(true)
      return
    }
    let cancelled = false
    const run = async () => {
      const meta = readMeta(workspaceId)
      // The cache on disk is the authority here, not whatever the first render
      // happened to hold: this decides whether work exists that the server has
      // never seen, and that answer must survive a reload.
      const local = readEnvelope()
      if (local && !envelope.current) envelope.current = local

      let remote: RemoteDoc | null = null
      let failure: string | null = null
      try {
        remote = await pullWorkspace(token, workspaceId)
      } catch (err) {
        failure = err instanceof ApiError ? err.message : messageFor('network')
      }
      if (cancelled) return

      if (remote && options.onPlan) options.onPlan(remote.plan ?? null)
      if (remote && options.onLimits) {
        options.onLimits(
          typeof remote.postsLimit === 'number' ? remote.postsLimit : null,
          remote.postsResetAt ?? null,
        )
      }

      if (!remote) {
        baseRev.current = meta?.rev ?? 1
        pushable.current = false
        setInfo(current => ({ ...current, status: 'unsynced', message: failure }))
        setBooted(true)
        return
      }

      baseRev.current = Number(remote.rev) || 1
      const decision = decideBoot(remote, meta, local, readOwner())

      // نسخة الجهاز بتتحفظ قبل أي استبدال، وبس لو فيها شغل مختلف فعلًا عن اللي
      // هنفتحه. الحفظ بيتكتب في نفس مكان باك أب ما قبل الحساب.
      const keepAside = (shape: StoredShape | null) => {
        if (!local || !hasUserWork(local.data)) return
        if (shape && JSON.stringify(local.data) === JSON.stringify(shape)) return
        backupLocalRaw()
      }

      if (decision.kind === 'choose') {
        // نسخة الجهاز أغنى أو عليها تغييرات مش ظاهرة في الأرقام: بنسأل.
        writeOwner(workspaceId)
        baseRev.current = decision.rev
        pushable.current = false
        setInfo(current => ({
          ...current,
          status: 'conflict',
          message: null,
          conflict: { rev: decision.rev, savedAt: decision.savedAt, updatedBy: decision.updatedBy, data: remote.data },
        }))
        setBooted(true)
        return
      }

      if (decision.kind === 'remote-rescue') {
        // نسخة الجهاز بلا هوية والسيرفر عنده: بنفتح السيرفر، ونسخة الجهاز
        // بتتحفظ قبل ما تتستبدل، عشان ما يتضيعش أي شغل محلي.
        keepAside(null)
        applyRef.current(decision.shape, remote.savedAt)
        writeOwner(workspaceId)
        settle(decision.rev, remote.savedAt)
        pushable.current = true
        setInfo(current => ({ ...current, flash: 'هوية العلامة كانت ناقصة على هذا الجهاز، ففتحنا نسخة السيرفر. نسختك السابقة محفوظة على هذا الجهاز.' }))
        window.setTimeout(() => setInfo(current => ({ ...current, flash: null })), 9000)
      } else if (decision.kind === 'remote') {
        // Replacing a copy that belongs to another workspace, or a local copy
        // that is not richer than the server's: keep it aside first, so nothing
        // of it is lost by opening this account.
        keepAside(decision.shape)
        applyRef.current(decision.shape, remote.savedAt)
        writeOwner(workspaceId)
        settle(decision.rev, remote.savedAt)
        pushable.current = true
      } else if (decision.kind === 'cached' || decision.kind === 'empty') {
        writeOwner(workspaceId)
        settle(decision.rev, remote.savedAt)
        pushable.current = true
      } else if (decision.kind === 'foreign-local') {
        // Someone else's copy is on this device. It is backed up, the screen
        // goes back to the seed, and nothing of it is sent anywhere.
        backupLocalRaw()
        applyRef.current(seedShape(), null)
        writeOwner(workspaceId)
        settle(decision.rev, remote.savedAt)
        setInfo(current => ({ ...current, flash: 'المتصفح ده كان فيه مساحة تانية. المساحة الجديدة بدأت من الأول، والنسخة القديمة اتحفظت على الجهاز.' }))
        pushable.current = true
      } else if (decision.kind === 'import') {
        // Nothing is written and nothing is uploaded: the screens are already
        // showing this copy, and it stays exactly as it is until the person
        // says yes. That is what makes «ليس الآن» safe. The copy is also put
        // aside now, so a later decision can never lose it.
        backupLocalRaw()
        pushable.current = false
        setInfo(current => ({
          ...current,
          status: 'import',
          rev: decision.rev,
          savedAt: decision.savedAt,
          importCandidate: { pieces: decision.pieces, savedAt: decision.savedAt },
        }))
      } else if (decision.kind === 'push-local') {
        writeOwner(workspaceId)
        pushable.current = true
        void flush('import-local')
      } else {
        pushable.current = false
        setInfo(current => ({
          ...current,
          status: 'blocked',
          rev: decision.rev,
          message: 'نسخة السيرفر اتحفظت بتحديث أحدث من التطبيق اللي معاك. حدّث الصفحة قبل ما تكتب فوقها.',
        }))
      }
      setBooted(true)
    }
    void run()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, token, workspaceId])

  // A push that has not landed keeps trying while the tab is open, and once
  // more the moment the connection comes back or the tab is hidden.
  useEffect(() => {
    if (!signedIn) return
    const kick = () => { if (pushable.current) void flush() }
    const onOnline = () => kick()
    const onHide = () => { if (document.visibilityState === 'hidden') kick() }
    window.addEventListener('online', onOnline)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('online', onOnline)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [signedIn, flush])

  useEffect(() => () => clearTimers(), [])

  const acceptImport = useCallback(() => {
    if (!workspaceId) return
    // The copy from before the account is kept aside first, so a move can be
    // undone by hand even if the upload is the last thing that ever succeeds.
    backupLocalRaw()
    pushable.current = true
    void flush('import-local').then(ok => {
      if (!ok) return
      writeOwner(workspaceId)
      setInfo(current => ({
        ...current,
        status: 'synced',
        importCandidate: null,
        dismissed: false,
        flash: 'انتقل شغلك من المتصفح إلى حسابك، وهو محفوظ على السيرفر من الآن. نسخة ما قبل النقل محفوظة على هذا الجهاز.',
      }))
      window.setTimeout(() => setInfo(current => ({ ...current, flash: null })), 9000)
    })
  }, [flush, workspaceId])

  const declineImport = useCallback(() => {
    pushable.current = false
    setInfo(current => ({ ...current, dismissed: true }))
  }, [])

  const takeServer = useCallback(() => {
    const conflict = info.conflict
    if (!workspaceId || !conflict) return
    const shape = shapeFromEnvelope(conflict.data)
    if (!shape) {
      setInfo(current => ({ ...current, status: 'blocked', message: 'نسخة السيرفر مش مفهومة للتطبيق ده.' }))
      return
    }
    backupLocalRaw()
    applyRef.current(shape, conflict.savedAt)
    baseRev.current = conflict.rev
    settle(conflict.rev, conflict.savedAt)
    pushable.current = true
    setInfo(current => ({ ...current, flash: 'فتحنا نسخة السيرفر. نسختك السابقة محفوظة على هذا الجهاز.' }))
    window.setTimeout(() => setInfo(current => ({ ...current, flash: null })), 9000)
  }, [info.conflict, workspaceId])

  const keepMine = useCallback(() => {
    const conflict = info.conflict
    if (!conflict) return
    baseRev.current = conflict.rev
    pushable.current = true
    setInfo(current => ({ ...current, status: 'saving', conflict: null, flash: 'رفعنا نسختك. نسخة السيرفر السابقة محفوظة في أرشيف المساحة.' }))
    void flush('import-local')
  }, [info.conflict, flush])

  const retry = useCallback(() => {
    if (pushable.current) { void flush(); return }
    // Nothing to push yet (an import or a conflict is waiting on a decision),
    // so the retry re-asks the server instead.
    if (!signedIn || !token || !workspaceId) return
    setInfo(current => ({ ...current, status: 'loading' }))
    pullWorkspace(token, workspaceId)
      .then(remote => {
        baseRev.current = Number(remote.rev) || 1
        const decision = decideBoot(remote, readMeta(workspaceId), envelope.current)
        if (decision.kind === 'remote-rescue') backupLocalRaw()
        if (decision.kind === 'remote' || decision.kind === 'remote-rescue') applyRef.current(decision.shape, remote.savedAt)
        settle(decision.rev, remote.savedAt)
        pushable.current = true
      })
      .catch((err: unknown) => {
        const code = err instanceof ApiError ? err.code : 'network'
        setInfo(current => ({ ...current, status: 'unsynced', message: messageFor(code) }))
      })
  }, [signedIn, token, workspaceId, flush])

  useEffect(() => {
    pendingFlush = () => flush('save')
    return () => { pendingFlush = null }
  }, [flush])

  return { info, booted, markDirty, flush, retry, acceptImport, declineImport, takeServer, keepMine }
}
