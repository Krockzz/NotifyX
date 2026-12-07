import { useEffect, useRef } from "react";
import {
  Activity,
  Archive,
  Bell,
  Boxes,
  Code2,
  FileText,
  Inbox,
  LayoutDashboard,
  ListChecks,
  Radio,
  Settings2,
  X,
} from "lucide-react";
import { Link } from "react-router";

const navigationGroups = [
  {
    label: "Main",
    items: [
      { id: "overview", label: "Overview", icon: LayoutDashboard },
      { id: "activity", label: "Audit Explorer", icon: Activity },
      { id: "events", label: "Event Timeline", icon: Inbox },
    ],
  },
  {
    label: "Operations",
    items: [
      { id: "notifications", label: "Notifications", icon: Bell },
      { id: "dlq", label: "Dead Letter Queue", icon: Archive },
    ],
  },
  {
    label: "Configuration",
    items: [
      { id: "event-types", label: "Event Types", icon: ListChecks },
      { id: "templates", label: "Templates", icon: FileText },
      { id: "keys", label: "API Keys", icon: Code2 },
      { id: "entities", label: "Entity Groups", icon: Boxes },
      { id: "channels", label: "Channels", icon: Radio },
      { id: "settings", label: "Settings", icon: Settings2 },
    ],
  },
];

function SectionLinks({ appId, currentSection, application, user, isCollapsed, onNavigate }) {
  return (
    <nav aria-label="Application sections" className="grid gap-4">
      {navigationGroups.map((group) => (
        <section key={group.label} aria-label={group.label}>
          {!isCollapsed && (
            <h2 className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-600">
              {group.label}
            </h2>
          )}
          <div className="grid gap-1">
            {group.items.map(({ id, label, icon: Icon }) => {
              const to = id === "overview"
                ? `/dashboard/${encodeURIComponent(appId)}`
                : `/dashboard/${encodeURIComponent(appId)}/${id}`;
              const active = currentSection === id;

              return (
                <Link
                  key={id}
                  to={to}
                  state={{ application, user }}
                  aria-current={active ? "page" : undefined}
                  aria-label={isCollapsed ? label : undefined}
                  title={isCollapsed ? label : undefined}
                  onClick={onNavigate}
                  className={`group flex min-h-10 items-center gap-3 rounded-lg px-3 text-[13px] transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 motion-reduce:transition-none ${isCollapsed ? "justify-center px-0" : ""} ${active ? "bg-accent-tint font-medium text-slate-100" : "text-slate-400 hover:bg-surface-2/70 hover:text-slate-100"}`}
                >
                  <Icon size={16} className={`shrink-0 transition-colors ${active ? "text-violet-300" : "text-slate-500 group-hover:text-slate-300"}`} aria-hidden="true" />
                  <span className={isCollapsed ? "sr-only" : ""}>{label}</span>
                  {active && !isCollapsed && <span className="ml-auto size-1.5 rounded-full bg-violet-300" aria-hidden="true" />}
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </nav>
  );
}

export default function ApplicationSidebar({
  appId,
  currentSection,
  application,
  user,
  isCollapsed = false,
  isMobileOpen = false,
  onCloseMobile,
}) {
  const dialogRef = useRef(null);

  useEffect(() => {
    if (isMobileOpen && dialogRef.current && !dialogRef.current.open) {
      dialogRef.current.showModal();
    } else if (!isMobileOpen && dialogRef.current?.open) {
      dialogRef.current.close();
    }
  }, [isMobileOpen]);

  return (
    <>
      <aside
        className={`hidden self-start rounded-xl border border-border bg-surface-1 p-2.5 transition-[width] duration-200 motion-reduce:transition-none lg:sticky lg:top-[84px] lg:block ${isCollapsed ? "w-[68px]" : "w-full"}`}
        aria-label="Application navigation"
      >
        <SectionLinks
          appId={appId}
          currentSection={currentSection}
          application={application}
          user={user}
          isCollapsed={isCollapsed}
        />
        <div className="mx-2 my-3 h-px bg-surface-2/80" />
        <Link
          to="/dashboard#applications"
          aria-label={isCollapsed ? "All applications" : undefined}
          title={isCollapsed ? "All applications" : undefined}
          className={`flex min-h-9 items-center rounded-lg px-3 text-xs text-slate-500 transition-colors hover:bg-surface-2/70 hover:text-slate-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 motion-reduce:transition-none ${isCollapsed ? "justify-center px-0" : ""}`}
        >
          <span aria-hidden="true">←</span>
          <span className={isCollapsed ? "sr-only" : "ml-2"}>All applications</span>
        </Link>
      </aside>

      <dialog
        ref={dialogRef}
        onClose={onCloseMobile}
        onCancel={onCloseMobile}
        aria-label="Application navigation"
        className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-[min(84vw,300px)] max-w-none border-0 border-r border-border bg-surface-1 p-4 text-slate-200 shadow-2xl shadow-black/50 backdrop:bg-slate-950/70 backdrop:backdrop-blur-sm lg:hidden"
      >
        <div className="mb-5 flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Application sections</p>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="grid size-8 place-items-center rounded-lg text-slate-400 transition hover:bg-surface-2/80 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 motion-reduce:transition-none"
          >
            <X size={17} aria-hidden="true" />
          </button>
        </div>
        <SectionLinks
          appId={appId}
          currentSection={currentSection}
          application={application}
          user={user}
          onNavigate={onCloseMobile}
        />
        <div className="mx-2 my-4 h-px bg-surface-2/80" />
        <Link
          to="/dashboard#applications"
          onClick={onCloseMobile}
          className="flex min-h-10 items-center rounded-lg px-3 text-sm text-slate-500 transition hover:bg-surface-2/70 hover:text-slate-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 motion-reduce:transition-none"
        >
          ← All applications
        </Link>
      </dialog>
    </>
  );
}
