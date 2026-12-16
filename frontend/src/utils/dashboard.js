import { useQuery } from "@tanstack/react-query";
import api from "../api/axiosInstance.js";
export const panel = "rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6";
export const action = "inline-flex items-center justify-center rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700";
export const url = (path,id,extra="") => path+"?organization="+encodeURIComponent(id)+extra;
export const money = n => new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}).format(Number(n||0));
export const dateTime = v => v ? new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"}).format(new Date(String(v).replace(" ","T").replace(/Z?$/,"Z"))) : "—";
export function useData(key,path,params={},enabled=true) {
 return useQuery({queryKey:[key,params],queryFn:async()=> (await api.get(path,{params})).data.data,enabled});
}
