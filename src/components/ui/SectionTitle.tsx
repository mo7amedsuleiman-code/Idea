import type { ReactNode } from 'react'
export function SectionTitle({title,subtitle,action}:{title:string;subtitle?:string;action?:ReactNode}) { return <div className="section-title"><div><h2>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div>{action}</div> }
