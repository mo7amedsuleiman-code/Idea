import { useSession } from '../../lib/session'

// الصلاحيات اللي جاية من السيرفر مع المساحة. لو الجلسة قديمة أو السيرفر لسه
// مايرجّعهاش، بنفتح كل حاجة: مساحة مالك واحد زي الأول، والسيرفر بيفرض أي حال.
export interface Caps { manager: boolean; full: boolean; generate: boolean; review: boolean; approve: boolean }

const ALL: Caps = { manager: true, full: true, generate: true, review: true, approve: true }

export function useCaps(): Caps {
  const session = useSession()
  const caps = session.activeWorkspace?.caps
  if (!caps) return ALL
  return {
    manager: caps.manager === true,
    full: caps.full === true,
    generate: caps.generate === true,
    review: caps.review === true,
    approve: caps.approve === true,
  }
}

export const canEditText = (caps: Caps) => caps.generate || caps.review || caps.full
export const canApprove = (caps: Caps) => caps.approve || caps.full

// نص السبب اللي بيظهر جنب الزرار المقفول، عشان الناس تفهم ليه مش شغال.
export const CAP_LABEL = {
  generate: 'توليد',
  review: 'مراجعة',
  approve: 'اعتماد',
  full: 'كل الصلاحيات',
} as const
