import {CUSTOMER_POLICY} from '../../lib/domain/customer-policy';
export function PolicyContent(){return <div className="policy-sections">{CUSTOMER_POLICY.map(([title,ar,text,translation])=><section key={title}><h3>{title}<span lang="ar" dir="rtl">{ar}</span></h3><p>{text}</p><p lang="ar" dir="rtl">{translation}</p></section>)}</div>}
