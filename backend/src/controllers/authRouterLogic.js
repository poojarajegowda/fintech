
import pool from "../config/db.js";
import bcrypt from "bcrypt"
import { signupSchema } from "../validations/authValidations.js";
import jwt from "jsonwebtoken";
import { generateAccessToken, generateRefreshToken, generateVerificationToken, hashVerificationToken } from "../utils/token.js";
import transporter from "../config/email.js";
import crypto from "crypto"


export const signup= async(req,res)=>{

    const result= signupSchema.safeParse(req.body)

    if (!result.success){
        return res.status(400).json({
    success: false,
    errors: result.error.issues.map((issue) => ({
      field: issue.path[0],
      message: issue.message,
    })),
  });
    }

    const {first_name,last_name,email,password,invitation_token: invitationToken} = result.data;

    try{

        if (invitationToken) {
          const [invitations] = await pool.query(
            `SELECT invite_email, invitation_expires_at
             FROM organization_member
             WHERE invitation_token_hash = ? AND status = 'pending'
             LIMIT 1`,
            [hashVerificationToken(invitationToken)],
          );
          const invitation = invitations[0];
          if (!invitation || new Date(invitation.invitation_expires_at).getTime() <= Date.now()) {
            return res.status(404).json({ message: "This invitation is invalid or has expired." });
          }
          if (invitation.invite_email.toLowerCase() !== email.toLowerCase()) {
            return res.status(403).json({ message: "Sign up with the email address that received this invitation." });
          }
        }

        //is email already exists
        const [existingUser]= await pool.query(
            `select id from user 
            where email=?`,
            [email])

        if (existingUser.length>0){
            return res.status(409).json({
                message:"Email already exists"
            })
        }

        //create the token for verification link

        const verificationToken = generateVerificationToken();

        //hash the token for verification lin
        const hashLinkPassword= hashVerificationToken(verificationToken)
        const expiryTime= new Date(Date.now()+ 15*60*1000)

        //verification link
        const returnTo = invitationToken ? `/accept-invitation?token=${invitationToken}` : "/login";
        const verificationUrl = new URL("/auth/verify-email", process.env.BACKEND_URL || "http://localhost:3000");
        verificationUrl.searchParams.set("token", verificationToken);
        verificationUrl.searchParams.set("returnTo", returnTo);
        const verificationLink = verificationUrl.toString();


      
        //hashing the password

        const hashedPassword= await bcrypt.hash(password,10)
        console.log(hashedPassword)

        const [createdUser]= await pool.query
        (`insert into user(first_name,last_name,email,password_hash,email_verified, verification_token_hash,
            verification_token_expires_at)
            values(?,?,?,?,false,?,?)`,
            [first_name,last_name,email,hashedPassword,hashLinkPassword,expiryTime])


                 //verification email logic part

  await transporter.sendMail({
  from: `"Fintech App" <${process.env.EMAIL_USER}>`,
  to: email,
  subject: "Verify your email",
  html: `
    <h2>Welcome to Fintech App!</h2>
    <p>Please click the link below to verify your email:</p>
    <a href="${verificationLink}">Verify Email</a>
  `
});

return res.status(201).json({
  message: "Signup successful. Please check your email to verify your account."
});


    }catch(err){
        console.log(err)
       return res.status(500).json({
        message:"Please try again sometime!!!"
       })
    }
}


export const login= async(req,res)=>{
    const {email,password}= req.body
    try{
        if(!email || !password){
            return res.status(400).json({
                message:"Please enter email and password"
            })
        }

        //check if email is there in the db

        const [existingEmail]= await pool.query("select * from user where email=?",[email])
         if (existingEmail.length === 0) {
    return res.status(401).json({
        message: "Invalid email or password"
    });
}

//from mail 
       
        const user=existingEmail[0]

        if (!user.email_verified) {
  return res.status(403).json({
    message: "Please verify your email before logging in"
  });
}

            //decypt the password
            const isPasswordMatch= await bcrypt.compare(password,user.password_hash)
            if(isPasswordMatch){
              //acess token and refresh token

                const accessToken = generateAccessToken(user);

                const refreshToken = generateRefreshToken(user);

const refreshTokenHash = crypto
  .createHash("sha256")
  .update(refreshToken)
  .digest("hex");

  const refreshExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

await pool.query(
  `UPDATE user
   SET refresh_token_hash = ?,
       refresh_token_expires_at = ?
   WHERE id = ?`,
  [refreshTokenHash, refreshExpiry, user.id]
);

res.cookie("accessToken", accessToken, {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  maxAge: 15*60*1000
});

res.cookie("refreshToken", refreshToken, {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  maxAge: 7 * 24 * 60 * 60 * 1000
});

                res.status(200).json({
                    message:"Loggedin successfull",
                    data:{
                        first_name: user.first_name,
                       last_name: user.last_name,
                        email: user.email
                    }
                })
            }else{
                return res.status(404).json({
                    message:"Invalid email and password"
                })
            }
    

    }catch(err){
        console.log(err)
        res.status(500).json({
            message:"Please try again after sometime"
        })
    }
}

export const verifyEmail = async (req, res) => {
  try {
    const { token } = req.query;

    if (!token) {
      return res.status(400).json({
        message: "Verification token is required"
      });
    }

    const hashVerifyToken= hashVerificationToken(token)

    const [users]= await pool.query(`
        select id, email, email_verified, verification_token_expires_at
        from user
        where verification_token_hash=?`,[hashVerifyToken])

        if (users.length === 0) {
  return res.status(400).json({
    message: "Invalid verification token"
  });
}

const user= users[0]

if (new Date(user.verification_token_expires_at) < new Date()) {
  return res.status(400).json({
    message: "Verification link has expired"
  });
}

await pool.query(
  `UPDATE user
   SET email_verified = TRUE,
       verification_token_hash = NULL,
       verification_token_expires_at = NULL
   WHERE id = ?`,
  [user.id]
);

    const requestedReturnTo = typeof req.query.returnTo === "string" ? req.query.returnTo : "/login";
    const invitationReturn = requestedReturnTo.match(/^\/accept-invitation\?token=([a-f0-9]{64})$/i);
    const frontendUrl = (process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/$/, "");
    const redirectUrl = new URL("/login", frontendUrl);
    if (invitationReturn) {
      redirectUrl.searchParams.set("returnTo", requestedReturnTo);
    }
    redirectUrl.searchParams.set("email", users[0].email);
    redirectUrl.searchParams.set("verified", "1");
    return res.redirect(redirectUrl.toString());

  } catch (error) {
  console.error("Email verification error:", error);

  return res.status(500).json({
    message: "Something went wrong"
  });
}
};
