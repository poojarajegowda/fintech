import { BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from "recharts";
export default function DashboardChart({data,keys,mode="bar"}) {
 if(!data?.length)return <p className="py-5 text-sm text-slate-500">No data for this period.</p>;
 const Chart=mode==="line"?LineChart:BarChart;
 return <div className="h-60 w-full"><ResponsiveContainer width="100%" height="100%"><Chart data={data}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="month" tick={{fontSize:11}}/><YAxis tick={{fontSize:11}}/><Tooltip/><Legend/>{keys.map(([key,color])=>mode==="line"?<Line key={key} type="monotone" dataKey={key} stroke={color} strokeWidth={2.5} dot={{r:3}}/>:<Bar key={key} dataKey={key} fill={color} radius={[4,4,0,0]}/>)}</Chart></ResponsiveContainer></div>;
}
