"use client";
import { useRef, type ReactNode } from 'react';
export function RecordDialog({ title, trigger, children, className = 'button small light' }: {title: string; trigger: ReactNode; children: ReactNode; className?: string}) {
 const ref = useRef<HTMLDialogElement>(null);
 return <><button type="button" className={className} onClick={() => ref.current?.showModal()}>{trigger}</button><dialog ref={ref} className="staff-modal" aria-label={title} onClick={e => {if(e.target === e.currentTarget) ref.current?.close();}}><div className="staff-modal-head"><h2>{title}</h2><button className="staff-modal-close" type="button" aria-label="Close" onClick={() => ref.current?.close()}>×</button></div>{children}</dialog></>;
}
