import { Router } from "express";
import { verifyJwt } from "../middlewares/auth.middlewares.js";
import { getOverviewAnalyticsController } from "../controllers/OverviewAnalytics.controllers.js";

const router = Router();

router.get("/:appId/overview", verifyJwt, getOverviewAnalyticsController);

router.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  const statusCode = error.statusCode || error.status || 500;
  const message = statusCode >= 500
    ? "Unable to load overview analytics"
    : error.message;

  return res.status(statusCode).json({
    success: false,
    message,
  });
});

export default router;
