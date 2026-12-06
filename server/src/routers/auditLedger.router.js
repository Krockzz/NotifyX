import { Router } from "express";
import {
  getAuditLogById,
  getAuditLogs,
} from "../controllers/AuditLedger.controllers.js";
import { getAuditAnalytics } from "../controllers/AuditAnalytics.controllers.js";
import { verifyJwt } from "../middlewares/auth.middlewares.js";

const router = Router();

router.get("/:appId/analytics", verifyJwt, getAuditAnalytics);
router.get("/:appId/:auditLogId", verifyJwt, getAuditLogById);
router.get("/:appId", verifyJwt, getAuditLogs);

export default router;
