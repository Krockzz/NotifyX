import { Router } from "express";
import { RegisterUser, LoginUser, logoutUser, VerifyEmail, ResendOTP} from "../controllers/User.controllers.js";
import { verifyJwt } from "../middlewares/auth.middlewares.js";


const router = new Router();

router.route("/register").post(RegisterUser)
router.route("/verify-email").post(VerifyEmail)
router.route("/login").post(LoginUser)
router.route("/resend-otp").post(ResendOTP);
router.route("/logout").post(verifyJwt , logoutUser)

export default router;