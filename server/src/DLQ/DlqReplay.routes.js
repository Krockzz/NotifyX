import { Router } from "express";
import {
    replayDeadLetterController,
    replayDashboardDeadLetterController,
    getDeadLetters,
    getDeadLettersController,
    getDashboardDeadLettersController,
    getDashboardDeadLetterByIdController,
    getDashboardDeadLetterAnalyticsController
} from "./DlqReplay.controller.js";
import { verifyApiKey } from "../middlewares/verify-api.middlewars.js";
import { verifyJwt } from "../middlewares/auth.middlewares.js";

const router = Router();

router.post( "/:deadLetterId/replay",  verifyApiKey, replayDeadLetterController);
router.post("/application/:appId/:deadLetterId/replay", verifyJwt, replayDashboardDeadLetterController);

router.get("/",verifyApiKey,getDeadLettersController);
router.get("/application/:appId", verifyJwt, getDashboardDeadLettersController);
router.get("/application/:appId/analytics", verifyJwt, getDashboardDeadLetterAnalyticsController);
router.get("/application/:appId/:deadLetterId", verifyJwt, getDashboardDeadLetterByIdController);

export default router;
