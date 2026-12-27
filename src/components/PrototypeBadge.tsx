// شارة «نسخة تجريبية»: علامة حالة صغيرة وثابتة في الركن، مش بانر ومش جزء من
// تدفّق الصفحة. مابتاخدش أي ضغطة (pointer-events: none) فمستحيل تحجب زر،
// وبتتشال من الشاشات كلها بسطر واحد في data/product.ts.
export function PrototypeBadge() {
  return <span className="proto-badge">نسخة تجريبية</span>
}
