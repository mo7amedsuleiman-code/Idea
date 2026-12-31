// The account session, in one place.
//
// Two things live here and nothing else does:
//   * the token the worker issued, kept in localStorage so a reload does not
//     sign anyone out, and attached to /api calls by ./api;
//   * the decision of who may open the dashboard. A visitor with no session and
//     no guest choice is sent to /auth with the page they asked for, and comes
//     back to it after signing in.
//
// The anonymous path is deliberate and stays open: a visitor who never signs up
// presses "المتابعة بدون حساب" once, the choice is remembered, and the tool
// behaves exactly as it did before accounts existed — the workspace keeps
// saving to localStorage through features/content/persist.ts.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { ApiError, apiCall } from './api'
import { deriveSecret, normalizeEmail } from './secret'

export interface Account { id: string; email: string; name: string; admin?: boolean; phone?: string | null }
export interface WorkspaceCaps { manager: boolean; full: boolean; generate: boolean; review: boolean; approve: boolean }
export interface WorkspaceRef { id: string; name: string; role: string; rev?: number; savedAt?: string | null; caps?: WorkspaceCaps | null }
interface StoredSession { token: string; user: Account; workspaces: WorkspaceRef[] }

export interface SignUpInput { email: string; password: string; inviteCode: string; workspaceName: string; phone?: string; plan?: string; planLabel?: string; planPrice?: string }
export interface SignUpResult { recoveryCodes: string[]; workspace: WorkspaceRef | null; token: string; plan: string | null; planRequest?: { id: string; state: string } | null }

const SESSION_KEY = 'siyaq.session.v1'
// المساحة المفتوحة: مفتاح منفصل، عشان الجلسة تفضل هي هي والقرار يتغير لوحده.
const ACTIVE_KEY = 'siyaq.activeWorkspace.v1'

function readActive(): string | null {
  try { const v = localStorage.getItem(ACTIVE_KEY); return v && v.trim() ? v.trim() : null } catch { return null }
}
function writeActive(id: string) {
  try { localStorage.setItem(ACTIVE_KEY, id) } catch { /* storage blocked */ }
}

function readSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const value = JSON.parse(raw) as Partial<StoredSession>
    if (!value || typeof value.token !== 'string' || !value.token) return null
    if (!value.user || typeof value.user.email !== 'string') return null
    return {
      token: value.token,
      user: value.user as Account,
      workspaces: Array.isArray(value.workspaces) ? (value.workspaces as WorkspaceRef[]) : [],
    }
  } catch { return null }
}

function writeSession(value: StoredSession | null) {
  try {
    if (value) localStorage.setItem(SESSION_KEY, JSON.stringify(value))
    else localStorage.removeItem(SESSION_KEY)
  } catch { /* storage blocked: the session still lives in memory for this tab */ }
}

interface SessionValue {
  signedIn: boolean
  token: string | null
  user: Account | null
  workspaces: WorkspaceRef[]
  /** المساحة الشغالة دلوقتي: اللي المستخدم فاتحها من قايمة مساحاته. */
  activeWorkspace: WorkspaceRef | null
  setActiveWorkspace(id: string): void
  signIn(email: string, password: string): Promise<void>
  signUp(input: SignUpInput): Promise<SignUpResult>
  renameWorkspace(workspaceId: string, name: string): Promise<void>
  /** براند جديد للحساب: مساحة عمل جديدة بمستند فاضي، وبتتنقل ليه. */
  createWorkspace(name: string): Promise<{ id: string } | { error: string }>
  signOut(): Promise<void>
}

const SessionContext = createContext<SessionValue | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<StoredSession | null>(readSession)
  const [activeId, setActiveId] = useState<string | null>(readActive)
  const checked = useRef(false)

  // A stored token is trusted enough to render immediately, then confirmed
  // against /api/me. Only a rejected token ends the session: a network failure
  // keeps it, so the tool still opens with no connection.
  useEffect(() => {
    if (checked.current) return
    checked.current = true
    if (!session) return
    const token = session.token
    apiCall<{ user: Account; workspaces: WorkspaceRef[] }>('/api/me', {}, { token })
      .then(me => {
        const next: StoredSession = { token, user: me.user, workspaces: me.workspaces ?? [] }
        writeSession(next)
        setSession(next)
      })
      .catch(err => {
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          writeSession(null)
          setSession(null)
        }
      })
  }, [session])

  const signIn = useCallback(async (email: string, password: string) => {
    const secret = await deriveSecret(password, email)
    const res = await apiCall<{ token: string; user: Account; workspaces: WorkspaceRef[] }>(
      '/api/auth/login',
      { email: normalizeEmail(email), secret },
    )
    const next: StoredSession = { token: res.token, user: res.user, workspaces: res.workspaces ?? [] }
    writeSession(next)
    setSession(next)
  }, [])

  const signUp = useCallback(async (input: SignUpInput) => {
    const secret = await deriveSecret(input.password, input.email)
    const res = await apiCall<{
      token: string
      user: Account
      workspace: WorkspaceRef
      recoveryCodes: string[]
      /** الباقة اللي اتقبلت وقت التسجيل، أو null لو الحساب بدأ على الافتراضي. */
      plan?: string | null
      /** الطلب اللي اتسجّل وقت التسجيل للباقة المختارة، لو السيرفر بيسجّل الطلبات. */
      planRequest?: { id: string; state: string } | null
    }>('/api/auth/signup', {
      email: normalizeEmail(input.email),
      secret,
      inviteCode: input.inviteCode.trim(),
      workspaceName: input.workspaceName.trim(),
      phone: (input.phone || '').trim(),
      // الباقة اللي اختارها في اللاندنج بتروح طلب للأدمن، ومبتتفعّلش من التسجيل.
      plan: (input.plan || '').trim(),
      planLabel: (input.planLabel || '').trim(),
      planPrice: (input.planPrice || '').trim(),
    })
    const next: StoredSession = {
      token: res.token,
      user: res.user,
      workspaces: res.workspace ? [res.workspace] : [],
    }
    writeSession(next)
    setSession(next)
    return {
      recoveryCodes: Array.isArray(res.recoveryCodes) ? res.recoveryCodes : [],
      workspace: res.workspace ?? null,
      token: res.token,
      plan: typeof res.plan === 'string' && res.plan ? res.plan : null,
      planRequest: res.planRequest && typeof res.planRequest.id === 'string' ? res.planRequest : null,
    }
  }, [])

  // اسم المساحة بيتغيّر على السيرفر الأول، وبعدها في الجلسة المحلية: الاسم
  // اللي في الهيدر هو نفس اللي في قاعدة البيانات، مش نسخة محلية بتتباعد.
  const renameWorkspace = useCallback(async (workspaceId: string, name: string) => {
    if (!session) throw new ApiError('no_session', 'محتاج تسجيل دخول.', 401)
    const res = await apiCall<{ name: string }>('/api/workspace/rename', { workspaceId, name }, { token: session.token })
    const next: StoredSession = {
      ...session,
      workspaces: session.workspaces.map(w => w.id === workspaceId ? { ...w, name: res.name || name } : w),
    }
    writeSession(next)
    setSession(next)
  }, [session])

  // Local first: the token is gone from this browser before the network call,
  // so a failed logout can never leave someone signed in by accident.
  const signOut = useCallback(async () => {
    // رسالة الترحيب مرة واحدة في الجلسة: الدخول الجديد يرحّب تاني، والتحديث لأ.
    try { sessionStorage.removeItem('siyaq.welcome.seen.v1') } catch { /* storage blocked */ }
    const token = session?.token ?? null
    writeSession(null)
    setSession(null)
    if (!token) return
    try { await apiCall('/api/auth/logout', {}, { token }) } catch { /* the session is already gone here */ }
  }, [session])

  const workspaces = session?.workspaces ?? []
  // لو المساحة المحفوظة اختفت (اتشال منها)، بنرجع لأول مساحة عنده.
  const activeWorkspace = workspaces.find(w => w.id === activeId) ?? workspaces[0] ?? null
  const setActiveWorkspace = useCallback((id: string) => { writeActive(id); setActiveId(id) }, [])

  const createWorkspace = useCallback(async (name: string) => {
    if (!session?.token) return { error: 'سجّل دخول الأول.' }
    try {
      const res = await apiCall<{ workspace: WorkspaceRef }>('/api/workspace/create', { name }, { token: session.token })
      const created = res.workspace
      if (!created || !created.id) return { error: 'السيرفر ما رجّعش البراند الجديد.' }
      const next: StoredSession = { ...session, workspaces: [...session.workspaces, created] }
      writeSession(next)
      setSession(next)
      writeActive(created.id)
      setActiveId(created.id)
      return { id: created.id }
    } catch (err) {
      const api = err as { message?: string }
      return { error: api && api.message ? api.message : 'تعذّر إنشاء البراند. جرّب تاني.' }
    }
  }, [session])

  const value = useMemo<SessionValue>(() => ({
    signedIn: !!session,
    token: session?.token ?? null,
    user: session?.user ?? null,
    workspaces: workspaces,
    activeWorkspace: activeWorkspace,
    createWorkspace,
    setActiveWorkspace: setActiveWorkspace,
    signIn,
    signUp,
    renameWorkspace,
    signOut,
  }), [session, workspaces, activeWorkspace, setActiveWorkspace, createWorkspace, signIn, signUp, renameWorkspace, signOut])

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext)
  if (!value) throw new Error('useSession outside SessionProvider')
  return value
}

// Every screen inside the product needs an account. Anyone without a session
// is sent to /auth and brought back to the page they asked for afterwards.
export function RequireSession({ children }: { children: ReactNode }) {
  const { signedIn } = useSession()
  const location = useLocation()
  if (!signedIn) {
    const returnTo = location.pathname + location.search
    return <Navigate to={`/auth?returnTo=${encodeURIComponent(returnTo)}`} replace />
  }
  return <>{children}</>
}
