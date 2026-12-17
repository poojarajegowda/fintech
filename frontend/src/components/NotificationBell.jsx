import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { io } from "socket.io-client";
import api from "../api/axiosInstance.js";

import { notificationConfig, notificationUrl, notificationTarget, relativeTime, notificationIcon } from "../utils/notificationManagement.js";

export function NotificationItem({item,onOpen}) {
  return <button type="button" onClick={()=>onOpen(item)} className={"flex w-full items-start gap-3 rounded-xl px-3 py-3 text-left transition hover:bg-indigo-50 "+(!item.is_read?"bg-indigo-50/55":"")}>
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-lg font-semibold text-indigo-700" aria-hidden="true">{notificationIcon(item.notification_type)}</span>
    <span className="min-w-0 flex-1"><span className="flex items-center gap-2"><span className="text-sm font-semibold text-slate-900">{item.title}</span>{!item.is_read&&<span className="h-2 w-2 rounded-full bg-indigo-600"/>}</span>
      <span className="mt-0.5 block text-sm text-slate-600">{item.message}</span><span className="mt-1 block text-xs text-slate-400">{relativeTime(item.created_at)}</span></span>
  </button>;
}

export default function NotificationBell({organizationId:org}) {
  const [count,setCount]=useState(0),[open,setOpen]=useState(false),[items,setItems]=useState([]),[toast,setToast]=useState(null),[error,setError]=useState("");
  const root=useRef(null),last=useRef(null),navigate=useNavigate();
  const load=async()=>{const [a,b]=await Promise.all([api.get("/notifications",notificationConfig(org)),api.get("/notifications/unread-count",notificationConfig(org))]);setItems(a.data.data);setCount(b.data.count);return a.data.data;};
  useEffect(()=>{
    if(!org)return;
    let active=true;
    const refresh=async()=>{try{const r=await api.get("/notifications/unread-count",notificationConfig(org));if(active)setCount(r.data.count);}catch{/* The workspace handles sign-in errors. */}};
    void refresh();
    const socket=io(import.meta.env.DEV?undefined:(import.meta.env.VITE_API_BASE_URL||undefined),{withCredentials:true,autoConnect:true});
    let refreshing=false;
    socket.on("connect",()=>{void refresh();});
    socket.on("disconnect",async reason=>{if(reason==="io server disconnect"&&active&&!refreshing){refreshing=true;try{await api.post("/auth/refresh-token");if(active)socket.connect();}catch{/* Sign in again to reconnect. */}finally{refreshing=false;}}});
    socket.on("connect_error",async e=>{if(e.message==="Authentication required"&&!refreshing){refreshing=true;try{await api.post("/auth/refresh-token");if(active)socket.connect();}catch{/* Sign in again to reconnect. */}finally{refreshing=false;}}});
    socket.on("notification:unread-count",p=>{if(active&&String(p.organizationId)===String(org))setCount(p.count);});
    socket.on("notification:read",p=>{if(active&&String(p.organizationId)===String(org)){void refresh();window.dispatchEvent(new Event("firmora:notifications"));}});
    socket.on("notification:new",async p=>{if(!active||String(p.organizationId)!==String(org))return;
      try{const r=await api.get("/notifications",notificationConfig(org));if(!active)return;setItems(r.data.data);setCount(r.data.unread_count);
        const n=r.data.data.find(x=>!x.is_read);if(n&&last.current!==n.id){last.current=n.id;setToast(n);}
        window.dispatchEvent(new Event("firmora:notifications"));
      }catch{/* Inbox can be refreshed when opened. */}
    });
    const onFocus=()=>void refresh();window.addEventListener("focus",onFocus);
    return()=>{active=false;socket.disconnect();window.removeEventListener("focus",onFocus);};
  },[org]);
  useEffect(()=>{if(!toast)return;const timer=setTimeout(()=>setToast(null),6000);return()=>clearTimeout(timer);},[toast]);
  useEffect(()=>{if(!open)return;const close=e=>{if(!root.current?.contains(e.target))setOpen(false);};const key=e=>{if(e.key==="Escape")setOpen(false);};document.addEventListener("pointerdown",close);document.addEventListener("keydown",key);return()=>{document.removeEventListener("pointerdown",close);document.removeEventListener("keydown",key);};},[open]);
  const toggle=()=>{setOpen(!open);if(!open){setError("");void load().catch(()=>setError("Could not load notifications."));}};
  const markAll=async()=>{try{await api.patch("/notifications/read-all",{},notificationConfig(org));await load();window.dispatchEvent(new Event("firmora:notifications"));}catch{setError("Could not mark notifications as read.");}};
  const openItem=async item=>{try{if(!item.is_read)await api.patch("/notifications/"+item.id+"/read",{},notificationConfig(org));setOpen(false);setToast(null);navigate(notificationTarget(item,org));}catch{setError("Could not open this notification.");}};
  if(!org)return null;
  return <div ref={root} className="relative">
    <button type="button" aria-label={"Notifications, "+count+" unread"} aria-expanded={open} onClick={toggle} className="relative flex size-9 items-center justify-center rounded-full text-slate-800 hover:bg-slate-50 hover:text-indigo-700">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>
      {count>0&&<span className="absolute right-0 top-0 min-w-4 rounded-full bg-red-500 px-1 text-center text-[10px] font-bold leading-4 text-white">{count>99?"99+":count}</span>}
    </button>
    {open&&<div className="fixed right-3 top-16 z-50 w-[min(380px,calc(100vw-2rem))] sm:absolute sm:-right-12 sm:top-12 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-4"><div><h2 className="font-semibold text-slate-950">Notifications</h2><p className="text-xs text-slate-500">{count} unread</p></div><button className="text-xs font-semibold text-indigo-700" onClick={()=>void markAll()}>Mark all as read</button></div>
      {error&&<p role="alert" className="px-4 py-2 text-sm text-rose-700">{error}</p>}
      <div className="max-h-96 space-y-1 overflow-y-auto p-2">{items.length?items.slice(0,8).map(n=><NotificationItem key={n.id} item={n} org={org} onOpen={openItem}/>):<p className="p-8 text-center text-sm text-slate-500">No notifications yet.</p>}</div>
      <div className="flex justify-between border-t border-slate-100 px-4 py-3 text-sm font-semibold text-indigo-700"><Link onClick={()=>setOpen(false)} to={notificationUrl("/notifications",org)}>View all</Link><Link onClick={()=>setOpen(false)} to={notificationUrl("/notification-preferences",org)}>Preferences</Link></div>
    </div>}
    {toast&&<div role="status" className="fixed bottom-5 right-5 z-50 w-[min(360px,90vw)] rounded-2xl border border-indigo-100 bg-white p-3 shadow-xl">
      <div className="flex items-start"><NotificationItem item={toast} org={org} onOpen={openItem}/><button aria-label="Dismiss notification" className="px-2 text-slate-400" onClick={()=>setToast(null)}>×</button></div>
    </div>}
  </div>;
}
