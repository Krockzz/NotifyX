import { index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.jsx"),
  route("/signup", "routes/signup.jsx"),
  route("/login", "routes/login.jsx"),
    route("/verify-email", "routes/verify-email.jsx"),
  // route("/verification-preview", "routes/verification-preview.jsx"),
  route("/dashboard", "routes/dashboard.jsx"),
  route("dashboard/:appId", "routes/application/layout.jsx", [
    index("routes/application/overview.jsx"),
    route("keys", "routes/application/api-keys.jsx"),
    route("entities", "routes/application/entity-groups.jsx"),
    route("events", "routes/application/events.jsx"),
    route("events/:eventId", "routes/application/event-details.jsx"),
    route("notifications", "routes/application/notifications.jsx"),
    route("notifications/:notificationId", "routes/application/notification-details.jsx"),
    route("dlq/:deadLetterId", "routes/application/dlq-details.jsx"),
    route("dlq", "routes/application/dlq.jsx"),
    route("event-types", "routes/application/event-types.jsx"),
    route("templates", "routes/application/templates.jsx"),
    route("channels", "routes/application/channels.jsx"),
    route("activity", "routes/application/activity.jsx"),
    route("settings", "routes/application/settings.jsx"),
  ]),
  route("/dashboard/delete/:appId", "routes/delete.jsx"),
  route("/logout", "routes/logout.jsx"),
];


