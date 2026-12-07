import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings2,
  Sun,
} from "lucide-react";
import { Form, Link, useLocation, useNavigate, useNavigation } from "react-router";
import NotifyXMark from "../NotifyXMark.jsx";
import { getEmailInitial } from "../../utils/getEmailInitial.js";
import useThemePreference from "../../hooks/useThemePreference.js";

const sectionLabels = {
  overview: "Overview",
  keys: "API Keys",
  entities: "Entity Groups",
  events: "Event Timeline",
  notifications: "Notifications",
  dlq: "Dead Letter Queue",
  "event-types": "Event Types",
  templates: "Templates",
  channels: "Channels",
  activity: "Audit Explorer",
  settings: "Settings",
};

export default function DashboardNavbar({
  user,
  applications = [],
  application,
  appId,
  isSidebarCollapsed = false,
  onToggleSidebar,
  onToggleMobileNavigation,
  hasApplicationNavigation = false,
}) {
  const accountRef = useRef(null);
  const avatarRef = useRef(null);
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const { theme, toggleTheme } = useThemePreference();
  const navigation = useNavigation();
  const location = useLocation();
  const navigate = useNavigate();
  const isLoggingOut = navigation.state !== "idle" && navigation.formAction === "/logout";
  const email = typeof user?.email === "string" ? user.email : "";
  const name = typeof user?.name === "string" && user.name.trim() ? user.name.trim() : "NotifyX user";
  const initial = getEmailInitial(email);
  const routeApplicationId = location.pathname.split("/").filter(Boolean)[1];
  const selectedAppId = appId || routeApplicationId || "";
  const sectionPath = location.pathname.split("/").filter(Boolean)[2] || "overview";
  const sectionLabel = sectionLabels[sectionPath] || "Application";
  const isApplicationRoute = location.pathname.startsWith("/dashboard/") && Boolean(routeApplicationId);
  const selectedApplication = application || applications.find((item) => String(item.id) === selectedAppId);
  const breadcrumb = isApplicationRoute
    ? `${selectedApplication?.appName || selectedApplication?.name || "Application"} / ${sectionLabel}${location.pathname.split("/").filter(Boolean).length > 3 ? " / Details" : ""}`
    : "Applications";

  useEffect(() => {
    function handlePointerDown(event) {
      if (!accountRef.current?.contains(event.target)) setIsAccountMenuOpen(false);
    }

    function handleKeyDown(event) {
      if (event.key === "Escape" && isAccountMenuOpen) {
        setIsAccountMenuOpen(false);
        avatarRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isAccountMenuOpen]);

  function handleApplicationChange(event) {
    const nextAppId = event.currentTarget.value;
    if (!nextAppId || nextAppId === selectedAppId) return;

    navigate(`/dashboard/${encodeURIComponent(nextAppId)}`);
  }

  const settingsPath = selectedAppId
    ? `/dashboard/${encodeURIComponent(selectedAppId)}/settings`
    : "/dashboard";

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-bg-base/90 text-slate-200 shadow-sm shadow-black/10 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-3 sm:px-5 lg:px-8">
        <div className="flex min-w-0 items-center gap-2.5">
          {hasApplicationNavigation && (
            <>
              <button
                type="button"
                onClick={onToggleSidebar}
                aria-label={isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                title={isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                className="hidden size-9 shrink-0 place-items-center rounded-lg border border-border text-slate-400 transition hover:bg-surface-2 hover:text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 lg:grid"
              >
                {isSidebarCollapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
              </button>
              <button
                type="button"
                onClick={onToggleMobileNavigation}
                aria-label="Open application navigation"
                className="grid size-9 shrink-0 place-items-center rounded-lg border border-border text-slate-400 transition hover:bg-surface-2 hover:text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 lg:hidden"
              >
                <Menu size={17} />
              </button>
            </>
          )}

          <Link to="/dashboard" className="flex shrink-0 items-center gap-2.5" aria-label="NotifyX applications">
            <span className="grid size-8 place-items-center rounded-lg border border-violet-300/20 bg-violet-400/10 text-violet-200">
              <NotifyXMark size={19} />
            </span>
            <span className="hidden text-[15px] font-semibold tracking-tight text-slate-100 min-[380px]:inline">
              Notify<span className="text-violet-300">X</span>
            </span>
          </Link>

          <div aria-hidden="true" className="mx-1 hidden h-6 w-px bg-border sm:block" />
          <p className="hidden max-w-[250px] truncate text-xs text-slate-500 sm:block" aria-label="Current location">
            {breadcrumb}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <label className="relative max-w-[100px] min-[380px]:max-w-[150px] sm:max-w-[220px]">
            <span className="sr-only">Select application</span>
            <select
              aria-label="Select application"
              value={selectedAppId}
              onChange={handleApplicationChange}
              disabled={applications.length === 0}
              className="h-9 w-full appearance-none rounded-lg border border-border bg-surface-1 py-0 pl-3 pr-8 text-xs font-medium text-slate-300 outline-none transition hover:border-violet-300/35 focus-visible:border-violet-300 focus-visible:ring-2 focus-visible:ring-violet-300/20 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {applications.length === 0 ? (
                <option value="">No applications</option>
              ) : (
                <>
                  {!selectedAppId && <option value="">All applications</option>}
                  {applications.map((item) => (
                    <option key={item.id} value={String(item.id)}>
                      {item.appName || item.name || "Untitled application"}
                    </option>
                  ))}
                </>
              )}
            </select>
            <ChevronDown size={13} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500" aria-hidden="true" />
          </label>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            aria-pressed={theme === "light"}
            title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            className="grid size-9 shrink-0 place-items-center rounded-lg border border-border text-slate-400 transition hover:bg-surface-2 hover:text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300"
          >
            {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
          </button>

          <div className="relative" ref={accountRef}>
            <button
              ref={avatarRef}
              type="button"
              aria-label="Account menu"
              aria-haspopup="menu"
              aria-expanded={isAccountMenuOpen}
              onClick={() => setIsAccountMenuOpen((isOpen) => !isOpen)}
              className="flex items-center gap-2 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-1"
            >
              <span className="grid size-9 place-items-center rounded-full border border-violet-300/20 bg-violet-400/10 text-sm font-semibold text-violet-200 transition hover:border-violet-200/40">
                {initial}
              </span>
              <ChevronDown size={14} className="hidden text-slate-500 sm:block" aria-hidden="true" />
            </button>

            {isAccountMenuOpen && (
              <div role="menu" aria-label="Account options" className="absolute right-0 top-[calc(100%+12px)] z-50 w-72 rounded-xl border border-border bg-surface-2 p-2 shadow-2xl shadow-black/40">
                <div className="flex min-w-0 items-center gap-3 px-2 py-2.5" role="none">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full border border-violet-300/20 bg-violet-400/10 text-sm font-semibold text-violet-200" aria-hidden="true">{initial}</span>
                  <span className="grid min-w-0 gap-1">
                    <strong className="truncate text-[13px] font-medium text-slate-100" title={name}>{name}</strong>
                    <span className="truncate text-xs text-slate-500" title={email}>{email || "Email unavailable"}</span>
                  </span>
                </div>
                <div className="my-1.5 h-px bg-border" role="separator" />
                <Link
                  to={settingsPath}
                  role="menuitem"
                  onClick={() => setIsAccountMenuOpen(false)}
                  className="flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 text-[13px] text-slate-400 transition-colors hover:bg-surface-1 hover:text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300"
                >
                  <Settings2 size={16} aria-hidden="true" />
                  <span>Settings</span>
                </Link>
                <div className="my-1.5 h-px bg-border" role="separator" />
                <Form action="/logout" method="post" role="none">
                  <button
                    type="submit"
                    role="menuitem"
                    disabled={isLoggingOut}
                    className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] text-slate-400 transition-colors hover:bg-rose-400/[0.08] hover:text-rose-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 disabled:cursor-wait disabled:opacity-60"
                  >
                    <LogOut size={16} aria-hidden="true" />
                    <span>{isLoggingOut ? "Logging out…" : "Log out"}</span>
                  </button>
                </Form>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
