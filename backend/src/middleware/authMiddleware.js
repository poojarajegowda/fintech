import jwt from "jsonwebtoken";

export const authMiddleware= (req,res,next)=>{

    try{

    const {token} =req.cookies;

    if(!token){
        return res.status(401).json({
            message:"PLease login"
        })
    }

    const decoded= jwt.verify(token,process.env.SECRET_KEY)

    console.log(decoded)

    //attach the decoded payload to the request
    req.loggedInUser= decoded
    

    next();

    }catch(err){
        return res.status(401).json({
      success: false,
      message: "Invalid or expired token. Please login again."
    });
    }
    

}


