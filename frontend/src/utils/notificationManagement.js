export const notificationConfig=org=>({headers:{"X-Organization-Id":String(org)},params:{organization:String(org)}});
export const notificationUrl=(path,org)=>path+"?organization="+encodeURIComponent(org);
export const notificationTarget=(n,org)=>{
  const paths={case:"/cases/",task:"/tasks/",hearing:"/cases/hearings/",invoice:"/invoices/",quotation:"/quotations/"};
  return notificationUrl((paths[n.entity_type]||"/notifications/")+n.entity_id,org);
};
export const relativeTime=value=>{
  const time=new Date(value).getTime();if(!Number.isFinite(time))return "";
  const minutes=Math.max(0,Math.floor((Date.now()-time)/60000));
  if(minutes<1)return "Just now";if(minutes<60)return minutes+" min ago";
  if(minutes<1440)return Math.floor(minutes/60)+" hr ago";
  return new Date(time).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"});
};
export const notificationIcon=type=>type.startsWith("CASE")?"▣":type.startsWith("HEARING")?"▦":type.startsWith("TASK")?"✓":type.startsWith("QUOTATION")?"◇":"₹";
