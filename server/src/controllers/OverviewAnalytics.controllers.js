import prisma from "../DB/index.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { getOverviewAnalytics } from "../services/overviewAnalytics.services.js";
import { parseOverviewFilters } from "../services/overviewAnalytics.validation.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const getOverviewAnalyticsController = asyncHandler(async (req, res) => {
  const { appId } = req.params;

  if (typeof appId !== "string" || !UUID_PATTERN.test(appId)) {
    throw new ApiError(400, "Application ID must be a valid ID");
  }

  const application = await prisma.application.findFirst({
    where: {
      id: appId,
      userId: req.user.id,
    },
    select: { id: true },
  });

  if (!application) {
    throw new ApiError(404, "Application not found");
  }

  const filters = parseOverviewFilters(req.query);
  const overview = await getOverviewAnalytics(application.id, filters);

  return res.status(200).json(
    new ApiResponse(200, overview, "Overview analytics fetched successfully"),
  );
});

export { getOverviewAnalyticsController };
