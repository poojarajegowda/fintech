import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import pool from "../config/db.js";
import { notificationRoom } from "./notificationWorker.js";

export const attachNotificationSocket = server => {
  const io=new Server(server,{cors:{origin:process.env.FRONTEND_URL||"http://localhost:5173",credentials:true}});
  io.use(async(socket,next)=>{
    try{
      const cookies=Object.fromEntries(String(socket.handshake.headers.cookie||"").split(";").map(c=>{const i=c.indexOf("=");return i<0?["",""]:[c.slice(0,i).trim(),decodeURIComponent(c.slice(i+1))];}));
      const claims=jwt.verify(cookies.accessToken,process.env.ACCESS_TOKEN_SECRET);
      if(!Number.isSafeInteger(Number(claims.id)))throw new Error("Invalid user");
      const [members]=await pool.query("SELECT organization_id FROM organization_member WHERE user_id=? AND status='active'",[claims.id]);
      socket.data.userId=Number(claims.id);
      socket.data.organizations=members.map(m=>Number(m.organization_id));
      socket.data.expires=claims.exp;
      next();
    }catch{next(new Error("Authentication required"));}
  });
  io.on("connection",socket=>{
    for(const org of socket.data.organizations)socket.join(notificationRoom(org,socket.data.userId));
    const timer=socket.data.expires?setTimeout(()=>socket.disconnect(true),Math.max(0,socket.data.expires*1000-Date.now())):null;
    socket.on("disconnect",()=>{if(timer)clearTimeout(timer);});
    // Room membership is derived exclusively from the verified cookie and database.
  });
  return io;
};
