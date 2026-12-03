import jwt from "jsonwebtoken";

export const authMiddleware= (req,res,next)=>{

    try{

    const {accessToken} =req.cookies;

    if(!accessToken){
        return res.status(401).json({
            message:"PLease login"
        })
    }

    const decoded= jwt.verify(accessToken,process.env.ACCESS_TOKEN_SECRET)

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


