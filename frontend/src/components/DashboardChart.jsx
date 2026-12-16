import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from "recharts";
export default function DashboardChart({data,keys}) {
 if(!data?.length)return <p className="py-5 text-sm text-slate-500">No data for this period.</p>;
 return <div className="h-60 w-full"><ResponsiveContainer width="100%" height="100%"><BarChart data={data}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="month" tick={{fontSize:11}}/><YAxis tick={{fontSize:11}}/><Tooltip/><Legend/>{keys.map(([key,color])=><Bar key={key} dataKey={key} fill={color} radius={[4,4,0,0]}/>)}</BarChart></ResponsiveContainer></div>;
}
