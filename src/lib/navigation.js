import {
  Activity,
  Bug,
  Building2,
  Database,
  Gauge,
  GitBranch,
  Inbox,
  KeyRound,
  LayoutDashboard,
  Radio,
  RefreshCw,
  ScrollText,
  Server,
  ServerCog,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Tablet,
  Tag,
} from "lucide-react";

/**
 * Application navigation. Phase 0 ships Overview and Settings; every other
 * module is routed to a consistent placeholder so navigation is final.
 */
export const NAV_GROUPS = [
  {
    label: "General",
    items: [
      { label: "Overview", to: "/", icon: LayoutDashboard },
      { label: "Clinics", to: "/clinics", icon: Building2 },
      { label: "Devices", to: "/devices", icon: Tablet },
      { label: "Incidents", to: "/incidents", icon: ShieldAlert },
    ],
  },
  {
    label: "Monitoring",
    items: [
      { label: "Authentication & Security", to: "/monitoring/auth-security", icon: ShieldCheck },
      { label: "Synchronization", to: "/monitoring/synchronization", icon: RefreshCw },
      { label: "Outbox Queues", to: "/monitoring/outbox-queues", icon: Inbox },
      { label: "Windows Services", to: "/monitoring/windows-services", icon: ServerCog },
      { label: "Licensing", to: "/licensing", icon: KeyRound },
      { label: "Backend API", to: "/monitoring/backend-api", icon: Server },
      { label: "Mobile Application", to: "/monitoring/mobile-application", icon: Smartphone },
      { label: "Databases", to: "/monitoring/databases", icon: Database },
      { label: "System Logs", to: "/monitoring/system-logs", icon: ScrollText },
      { label: "Live Events", to: "/monitoring/live-events", icon: Radio },
    ],
  },
  {
    label: "Diagnostics",
    items: [
      { label: "Traces", to: "/monitoring/traces", icon: GitBranch },
      { label: "Crash Monitoring", to: "/monitoring/crashes", icon: Bug },
      { label: "Releases", to: "/monitoring/releases", icon: Tag },
      { label: "Usage Analytics", to: "/monitoring/usage", icon: Activity },
      { label: "Telemetry Health", to: "/monitoring/telemetry-health", icon: Gauge },
    ],
  },
  {
    label: "Administration",
    items: [{ label: "Settings", to: "/settings", icon: Settings }],
  },
];