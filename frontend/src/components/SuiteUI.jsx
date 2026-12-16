import { Link } from "react-router-dom";

const paths={
 home:"M3 10l9-7 9 7v10h-6v-7H9v7H3z",
 cases:"M3 7h18v14H3z M8 7V4h8v3 M3 12h18",
 clients:"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M18 8a3 3 0 0 1 0 6 M22 21v-2a4 4 0 0 0-3-4",
 calendar:"M3 5h18v16H3z M7 3v4 M17 3v4 M3 10h18",
 tasks:"M4 5h14v16H4z M8 12l3 3 8-9",
 docs:"M6 3h9l5 5v13H6z M14 3v6h6 M9 13h7 M9 17h5",
 money:"M4 6h16v13H4z M4 10h16 M8 15h3",
 chart:"M3 21h18 M6 17v-5 M12 17V8 M18 17V3",
 bell:"M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4",
 activity:"M2 12h5l3-8 4 16 3-8h5",
 settings:"M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M12 2v3 M12 19v3 M2 12h3 M19 12h3",
 building:"M3 21h18 M5 21V5l7-3 7 3v16 M9 8h1 M14 8h1 M9 12h1 M14 12h1 M10 21v-5h4v5",
 plus:"M12 4v16 M4 12h16",
 clock:"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 7v5l4 2",
 alert:"M12 3l10 18H2z M12 9v5 M12 17h.01",
 user:"M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M4 21a8 8 0 0 1 16 0",
};
export function SuiteIcon({name="chart",size=18}) {
 return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]||paths.chart}/></svg>;
}
export function SuiteHeading({crumb,title,description,children}) {
 return <div className="suite-heading"><div><div className="suite-crumb">{crumb}</div><h1>{title}</h1>{description&&<p>{description}</p>}</div><div className="suite-heading-actions">{children}</div></div>;
}
export function SuiteStats({items}) {
 return <div className={"suite-stats suite-stats-"+items.length}>{items.map(({label,value,icon,tone="violet",to,detail})=>{
  const content=<><span className={"suite-stat-icon "+tone}><SuiteIcon name={icon}/></span><span className="suite-stat-copy"><span className="suite-stat-label">{label}</span><strong>{value??"—"}</strong>{detail&&<small>{detail}</small>}</span></>;
  return to?<Link key={label} to={to} className="suite-stat">{content}</Link>:<div key={label} className="suite-stat">{content}</div>;
 })}</div>;
}
export function SuitePanel({title,subtitle,to,children,className=""}) {
 return <section className={"suite-panel "+className}><div className="suite-panel-head"><div><h2>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div>{to&&<Link to={to}>View all <span aria-hidden="true">→</span></Link>}</div>{children}</section>;
}
