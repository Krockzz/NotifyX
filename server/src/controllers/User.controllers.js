import prisma from "../DB/index.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import {asyncHandler} from "../utils/asyncHandler.js"
import { GenerateAccessToken, hashPassword } from "../utils/BasicFuntions.js";
import { GenerateRefreshToken } from "../utils/BasicFuntions.js";
import { isPasswordCorrect } from "../utils/BasicFuntions.js";
import { createOTP } from "../services/otp.service.js";
import { sendVerificationOTP } from "../services/authEmail.service.js";
import { verifyOTP } from "../services/otp.service.js";
import { sendWelcomeEmail, sendLoginSuccessEmail } from "../services/authEmail.service.js";



const GenerateAccessRefreshTokens = async (User) => {

    try{

    const user = await prisma.user.findUnique({

        where : {

            id : User.id
        }
    })

    const accessToken = GenerateAccessToken(user)
    const RefreshToken = GenerateRefreshToken(user)

    await prisma.user.update({

        where :{
            id : User.id
        }, 

        data : {

            refreshTokens : RefreshToken


        }
    })

    return {accessToken , RefreshToken}

}
catch(err){

    return new ApiError(

        500,
        "Something went wrong while Generating Tokens"
    )
}

}


const RegisterUser = asyncHandler(async (req, res) => {

    const { UserName, email, password } = req.body;

  
    if (
        [UserName, email, password]
            .some(field => !field?.trim())
    ) {
        throw new ApiError(
            400,
            "All fields are required"
        );
    }

    const existingEmail = await prisma.user.findUnique({
        where: {
            email
        }
    });

    if (existingEmail) {

        if (existingEmail.isEmailVerified) {
            throw new ApiError(
                409,
                "An account with this email already exists. Please login."
            );
        }

        const otp = await createOTP(existingEmail.id);

        try {

            await sendVerificationOTP({
                email: existingEmail.email,
                UserName: existingEmail.UserName,
                otp
            });

        } catch (error) {

            console.error(
                "Verification email failed:",
                error.message
            );

            throw new ApiError(
                502,
                "Your account already exists but verification email could not be sent. Please try again later."
            );
        }

        return res.status(200).json(
            new ApiResponse(
                200,
                {
                    userId: existingEmail.id,
                    email: existingEmail.email,
                    isEmailVerified: false,
                    nextStep: "VERIFY_EMAIL"
                },
                "Account already exists but is not verified. A verification OTP has been sent."
            )
        );
    }

  
    const existingUsername = await prisma.user.findUnique({
        where: {
            UserName
        }
    });

    if (existingUsername) {
        throw new ApiError(
            409,
            "Username already exists. Please choose another username."
        );
    }

    const hashedPassword = await hashPassword(password);


    const user = await prisma.user.create({
        data: {
            UserName,
            email,
            password: hashedPassword,
            isEmailVerified: false
        },
        select: {
            id: true,
            UserName: true,
            email: true
        }
    });

    const otp = await createOTP(user.id);


    try {

        await sendVerificationOTP({
            email: user.email,
            UserName: user.UserName,
            otp
        });

    } catch (error) {

        console.error(
            "Verification email failed:",
            error.message
        );

        throw new ApiError(
            502,
            "Account created, but verification email could not be sent. Please try again later."
        );
    }

    return res.status(201).json(
        new ApiResponse(
            201,
            {
                userId: user.id,
                email: user.email,
                isEmailVerified: false,
                nextStep: "VERIFY_EMAIL"
            },
            "Verification OTP sent to your email"
        )
    );
});





const VerifyEmail = asyncHandler(async (req, res) => {

    const { userId, otp } = req.body;

    if (!userId || !otp) {
        throw new ApiError(
            400,
            "User ID and OTP are required"
        );
    }

    if (!/^\d{6}$/.test(String(otp))) {
        throw new ApiError(
            400,
            "OTP must be a valid 6-digit code"
        );
    }

  
    const user = await prisma.user.findUnique({
        where: {
            id: userId
        },
        select: {
            id: true,
            UserName: true,
            email: true,
            isEmailVerified: true
        }
    });

    if (!user) {
        throw new ApiError(
            404,
            "User not found"
        );
    }

    if (user.isEmailVerified) {
        throw new ApiError(
            400,
            "Email is already verified"
        );
    }

    
    await verifyOTP(userId, String(otp));

 
    try {

        await sendWelcomeEmail({
            email: user.email,
            UserName: user.UserName
        });

    } catch (error) {

  
        console.error(
            "Welcome email failed:",
            error.message
        );
    }

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                userId: user.id,
                email: user.email,
                isEmailVerified: true
            },
            "Email verified successfully"
        )
    );
});


const ResendOTP = asyncHandler(async (req, res) => {

    const { userId } = req.body;

    if (!userId) {
        throw new ApiError(
            400,
            "User ID is required"
        );
    }

    const user = await prisma.user.findUnique({
        where: {
            id: userId
        },
        select: {
            id: true,
            UserName: true,
            email: true,
            isEmailVerified: true
        }
    });

    if (!user) {
        throw new ApiError(
            404,
            "User not found"
        );
    }

    if (user.isEmailVerified) {
        throw new ApiError(
            400,
            "Email is already verified"
        );
    }


    const otp = await createOTP(user.id);


    try {

        await sendVerificationOTP({
            email: user.email,
            UserName: user.UserName,
            otp
        });

    } catch (error) {

        console.error(
            "Resending verification OTP failed:",
            error.message
        );

        throw new ApiError(
            502,
            "Unable to send verification email. Please try again later."
        );
    }

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                userId: user.id,
                email: user.email
            },
            "A new verification OTP has been sent"
        )
    );
});



const LoginUser = asyncHandler(async (req, res) => {

    const { email, password } = req.body;


    if (!email || !password) {
        throw new ApiError(
            400,
            "Both fields are required!"
        );
    }

    const user = await prisma.user.findUnique({
        where: {
            email
        }
    });

    if (!user) {
        throw new ApiError(
            400,
            "Unauthorized User"
        );
    }

    const isPasswordValid = await isPasswordCorrect(
        password,
        user.password
    );

    if (!isPasswordValid) {
        throw new ApiError(
            400,
            "Wrong password"
        );
    }

    if (!user.isEmailVerified) {

        return res.status(403).json(
            new ApiResponse(
                403,
                {
                    userId: user.id,
                    email: user.email,
                    isEmailVerified: false,
                    nextStep: "VERIFY_EMAIL"
                },
                "Please verify your email before logging in."
            )
        );
    }

    const { accessToken, RefreshToken } =
        await GenerateAccessRefreshTokens(user);

    const loggedInUser = await prisma.user.findUnique({
        where: {
            id: user.id
        },
        select: {
            UserName: true,
            email: true
        }
    });

    try {

        await sendLoginSuccessEmail({
            email: user.email,
            UserName: user.UserName
        });

    } catch (error) {

        console.error(
            "Login notification email failed:",
            error.message
        );
    }

  
    const options = {
        httpOnly: true,
        secure: true,
        sameSite: "None",
        path: "/"
    };

    return res
        .status(200)
        .cookie("accessToken", accessToken, options)
        .cookie("refreshTokens", RefreshToken, options)
        .json(
            new ApiResponse(
                200,
                {
                    user: loggedInUser,
                    accessToken,
                    refreshTokens: RefreshToken
                },
                "User logged in successfully"
            )
        );
});






const logoutUser = asyncHandler(async (req, res) => {

    await new Promise (res => setTimeout(res, 5000))

    if (!req.user || !req.user.id) {
        return res
            .status(400)
            .json(
                new ApiResponse(
                    400,
                    {},
                    "Invalid user"
                )
            );
    }

    await prisma.user.update({
        where: {
            id: req.user.id
        },
        data: {
            refreshTokens: null
        }
    });

    const options = {
        httpOnly: true,
        secure: true,
        sameSite: "None",
        path: "/"
    };

    return res
        .status(200)
        .clearCookie("accessToken", options)
        .clearCookie("refreshTokens", options)
        .json(
            new ApiResponse(
                200,
                {},
                "User logged Out"
            )
        );
});


export {
    RegisterUser,
    VerifyEmail,
    LoginUser,
    logoutUser,
    ResendOTP
}