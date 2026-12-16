import pool from "../config/db.js"

export const getCurrentUser = async (req,res)=>{
    const {id}= req.loggedInUser
    try{
        const [user_info] = await pool.query(
            "select id, first_name, last_name, email from user where id=?",
            [id]
        )
        if(user_info.length==0){
            return res.status(404).json({
                message:"User not found"
            })
        }
        const user=user_info[0]
        res.status(200).json({
            status:true,
            data:{
                id:user.id,
                last_name:user.last_name,
                first_name:user.first_name,
                full_name:user.first_name+" "+user.last_name,
                email:user.email
            }
        })

    }catch(err){
        res.status(500).json({
            message:"Something went wrong please try again later"
        })
    }

}