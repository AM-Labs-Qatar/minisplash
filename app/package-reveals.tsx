'use client';
import { useEffect } from 'react';
export function PackageReveals(){useEffect(()=>{
 if(window.matchMedia('(prefers-reduced-motion: reduce)').matches||!('IntersectionObserver' in window))return;
 const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add('package-arrived');observer.unobserve(entry.target);}}),{threshold:.12});
 document.querySelectorAll('.party-card').forEach(card=>{card.classList.add('package-reveal');observer.observe(card)});
 return()=>{observer.disconnect();document.querySelectorAll('.package-reveal').forEach(card=>card.classList.remove('package-reveal'));};
 },[]);return null;}
