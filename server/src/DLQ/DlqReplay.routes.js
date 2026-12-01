import { Router } from "express";
import {
    replayDeadLetterController,
    getDeadLetters,
    getDeadLettersController,
    getDashboardDeadLettersController,
    getDashboardDeadLetterByIdController
} from "./DlqReplay.controller.js";
import { verifyApiKey } from "../middlewares/verify-api.middlewars.js";
import { verifyJwt } from "../middlewares/auth.middlewares.js";

const router = Router();

router.post( "/:deadLetterId/replay",  verifyApiKey, replayDeadLetterController);

router.get("/",verifyApiKey,getDeadLettersController);
router.get("/application/:appId", verifyJwt, getDashboardDeadLettersController);
router.get("/application/:appId/:deadLetterId", verifyJwt, getDashboardDeadLetterByIdController);

export default router;
