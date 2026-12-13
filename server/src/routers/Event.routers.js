import { verifyApiKey } from "../middlewares/verify-api.middlewars.js";
import { Router } from "express";
import { ingestEvent, getEvents, getEventById } from "../controllers/Event.controllers.js";
import {verifyJwt} from "../middlewares/auth.middlewares.js"

const router = new Router()

router.route("/").post(verifyApiKey , ingestEvent)
router.route("/:appId").get( verifyJwt, getEvents);
router.route("/:appId/:eventId").get( verifyJwt, getEventById);

export default router