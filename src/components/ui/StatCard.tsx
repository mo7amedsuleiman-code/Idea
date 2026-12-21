import type { LucideIcon } from 'lucide-react'
export function StatCard({label,value,change,icon:Icon,tone='blue'}:{label:string;value:string;change:string;icon:LucideIcon;tone?:string}) { return <div className="stat-card"><div className={`stat-icon ${tone}`}><Icon size={19}/></div><div className="stat-copy"><span>{label}</span><strong>{value}</strong><small>{change}</small></div></div> }
