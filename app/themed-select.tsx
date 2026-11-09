'use client';
import { Children, isValidElement, useId, useRef, type ReactNode, type ChangeEvent } from 'react';
import {Icon} from './icons';
type Props = {name?: string; value: string; onChange: (event: ChangeEvent<HTMLSelectElement>) => void; children: ReactNode};
type OptionProps = {value?: string; label?: string; disabled?: boolean; children?: ReactNode};
function options(nodes: ReactNode, group = ''): {value:string; label:ReactNode; group:string; disabled:boolean}[] {
  return Children.toArray(nodes).flatMap(node => {
    if (!isValidElement<OptionProps>(node)) return [];
    if (node.type === 'option') return [{value:String(node.props.value ?? ''),label:node.props.children,group,disabled:Boolean(node.props.disabled)}];
    return options(node.props.children, node.type === 'optgroup' ? node.props.label ?? '' : group);
  });
}
export function ThemedSelect({name,value,onChange,children}:Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const select = useRef<HTMLSelectElement>(null);
  const id = useId();
  const items = options(children);
  function choose(next:string) {
    const element=select.current;
    if(element){element.value=next;onChange({target:element,currentTarget:element} as ChangeEvent<HTMLSelectElement>);}
    dialog.current?.close();
  }
  return <span className="themed-select">
    <select ref={select} name={name} value={value} onChange={onChange} hidden aria-hidden="true" tabIndex={-1}>{children}</select>
    <button type="button" className="select-trigger" aria-haspopup="dialog" aria-controls={id} onClick={()=>dialog.current?.showModal()}>{items.find(item=>item.value===value)?.label ?? 'Choose an option'}<Icon name="down"/></button>
    <dialog id={id} ref={dialog} className="themed-options" aria-label="Choose an option" onClick={e=>{e.stopPropagation();if(e.target===dialog.current)dialog.current?.close();}}>
      <div className="select-heading"><b>Choose an option</b><button type="button" aria-label="Close options" onClick={()=>dialog.current?.close()}><svg className="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>
      <div className="select-options">{items.map((item,index)=><span key={item.value+index}>{item.group!==items[index-1]?.group&&item.group?<small>{item.group}</small>:null}<button type="button" disabled={item.disabled} aria-pressed={value===item.value} onClick={event=>{event.preventDefault();event.stopPropagation();choose(item.value);}}>{item.label}{value===item.value?<Icon name="check"/>:null}</button></span>)}</div>
    </dialog>
  </span>;
}
