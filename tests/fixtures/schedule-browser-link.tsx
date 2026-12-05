import type {ReactNode} from 'react'
export default function ScheduleBrowserLink({href,children,className}:{href:string;children:ReactNode;className?:string}){
 return <a href={href} className={className}>{children}</a>
}
