// The five-step explainer, extracted from the splash so it can be placed on the
// landing page (after the user is already interested) instead of on the entry
// screen. Nothing renders it on `/` today; import it where it belongs:
//
//   import { SplashSteps } from '../components/SplashSteps'
//   <SplashSteps />
//
// Styling stays in public.css under `.pub-splash-steps`, so it drops into any
// public page unchanged. Pass `className` for spacing at the call site.

export const SPLASH_STEPS = [
  'نتعرف على علامتك',
  'نبني معجمها ونبرتها',
  'نفهم نوع المحتوى',
  'نختار طريقة الكتابة',
  'نكتب ونراجع ونعتمد',
]

const NUMS = ['١', '٢', '٣', '٤', '٥']

export function SplashSteps({ className = '' }: { className?: string }) {
  return <ol className={`pub-splash-steps ${className}`.trim()}>
    {SPLASH_STEPS.map((step, i) => <li key={step}><b>{NUMS[i]}.</b>{step}</li>)}
  </ol>
}
