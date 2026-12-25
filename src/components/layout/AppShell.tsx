import React, { useMemo, useState, useRef, useEffect } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Building2,
  Users,
  CalendarRange,
  ClipboardCheck,
  AlertTriangle,
  ReceiptIndianRupee,
  BarChart3,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Bell,
  Sun,
  Moon,
  ChevronRight,
  Menu,
  X,
  UserCheck,
  MapPin,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { hasPermission, ROLE_META } from '../../data/permissions';
import type { ModuleKey, UserRole } from '../../types/models';
import { BrandLogo } from '../ui/BrandLogo';
import { ToastContainer } from '../ui/ToastContainer';

interface NavItem {
  key: ModuleKey;
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

const BREADCRUMB_LABELS: Record<string, string> = {
  '': 'Dashboard',
  'clients-sites': 'Clients & Sites',
  guards: 'Guard Directory',
  roster: 'Roster & Deployment',
  attendance: 'Attendance & Patrol Logs',
  incidents: 'Incidents & Follow-up',
  billing: 'Payroll & Client Billing',
  reports: 'Reports & Analytics',
  settings: 'Settings',
};

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  const searchRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const roleRef = useRef<HTMLDivElement>(null);

  const location = useLocation();
  const navigate = useNavigate();

  const {
    settings,
    branches,
    sites,
    guards,
    roster,
    attendance,
    incidents,
    billing,
    notifications,
    setTheme,
    switchRole,
    setSelectedBranch,
    markAllNotificationsRead,
    markNotificationRead,
  } = useAppStore();

  const activeRole = settings.activeRole;

  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
  }, [settings.theme]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) setSearchFocused(false);
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
      if (roleRef.current && !roleRef.current.contains(e.target as Node)) setRoleMenuOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const unfilledCount = useMemo(
    () => roster.filter((r) => !r.archived && r.status === 'Unfilled').length,
    [roster]
  );
  const pendingApprovalCount = useMemo(
    () => attendance.filter((a) => !a.archived && a.supervisorApproval === 'Pending').length,
    [attendance]
  );
  const openIncidentCount = useMemo(
    () =>
      incidents.filter(
        (i) => !i.archived && (i.status === 'Open' || i.status === 'Escalated' || i.status === 'Investigating')
      ).length,
    [incidents]
  );
  const unreadNotifCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const navGroups: { title: string; items: NavItem[] }[] = [
    {
      title: 'Operations',
      items: [
        { key: 'dashboard', label: 'Dashboard', to: '/', icon: LayoutDashboard },
        { key: 'clients', label: 'Clients & Sites', to: '/clients-sites', icon: Building2 },
        { key: 'guards', label: 'Guard Directory', to: '/guards', icon: Users },
        {
          key: 'roster',
          label: 'Roster & Deployment',
          to: '/roster',
          icon: CalendarRange,
          badge: unfilledCount || undefined,
        },
        {
          key: 'attendance',
          label: 'Attendance & Patrol',
          to: '/attendance',
          icon: ClipboardCheck,
          badge: pendingApprovalCount || undefined,
        },
      ],
    },
    {
      title: 'Risk & Finance',
      items: [
        {
          key: 'incidents',
          label: 'Incidents & Follow-up',
          to: '/incidents',
          icon: AlertTriangle,
          badge: openIncidentCount || undefined,
        },
        { key: 'billing', label: 'Payroll & Billing', to: '/billing', icon: ReceiptIndianRupee },
        { key: 'reports', label: 'Reports & Analytics', to: '/reports', icon: BarChart3 },
      ],
    },
    {
      title: 'System',
      items: [{ key: 'settings', label: 'Settings', to: '/settings', icon: Settings }],
    },
  ];

  // Global search results
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: { type: string; ref: string; label: string; sub: string; to: string }[] = [];
    sites
      .filter((s) => `${s.refId} ${s.clientName} ${s.siteName} ${s.address}`.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((s) =>
        results.push({ type: 'Site', ref: s.refId, label: s.siteName, sub: s.clientName, to: `/clients-sites/${s.id}` })
      );
    guards
      .filter((g) => `${g.refId} ${g.alias} ${g.employeeCode} ${g.roleLabel}`.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((g) =>
        results.push({ type: 'Guard', ref: g.refId, label: g.alias, sub: g.employeeCode, to: `/guards/${g.id}` })
      );
    roster
      .filter((r) => `${r.refId} ${r.postLabel} ${r.date} ${r.shift}`.toLowerCase().includes(q))
      .slice(0, 2)
      .forEach((r) =>
        results.push({ type: 'Roster', ref: r.refId, label: `${r.postLabel} (${r.shift})`, sub: r.date, to: `/roster` })
      );
    incidents
      .filter((i) => `${i.refId} ${i.category} ${i.description}`.toLowerCase().includes(q))
      .slice(0, 2)
      .forEach((i) =>
        results.push({ type: 'Incident', ref: i.refId, label: i.category, sub: i.status, to: `/incidents/${i.id}` })
      );
    billing
      .filter((b) => `${b.refId} ${b.partyNameSnapshot} ${b.type}`.toLowerCase().includes(q))
      .slice(0, 2)
      .forEach((b) =>
        results.push({ type: b.type, ref: b.refId, label: b.partyNameSnapshot, sub: b.status, to: `/billing/${b.id}` })
      );
    return results;
  }, [searchQuery, sites, guards, roster, incidents, billing]);

  const segments = location.pathname.split('/').filter(Boolean);
  const breadcrumbs =
    segments.length === 0
      ? [{ label: 'Dashboard', to: '/' }]
      : [
          { label: 'Home', to: '/' },
          ...segments.map((seg, idx) => ({
            label:
              idx === 0
                ? BREADCRUMB_LABELS[seg] ?? seg
                : seg.length > 14
                ? 'Detail View'
                : seg.toUpperCase(),
            to: '/' + segments.slice(0, idx + 1).join('/'),
          })),
        ];

  const sidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full bg-midnight-900 text-steel-100 select-none">
      {/* Brand */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-midnight-700/80 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="bg-white/95 rounded-lg p-1 shrink-0">
            <BrandLogo compact />
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight text-white truncate">
                {settings.productName}
              </div>
              <div className="text-[10px] uppercase tracking-wider text-accent-400 font-semibold truncate">
                Guard Operations
              </div>
            </div>
          )}
        </div>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="p-1.5 rounded-lg text-steel-300 hover:bg-midnight-800"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="p-1.5 rounded-lg text-steel-400 hover:text-white hover:bg-midnight-800 hidden lg:inline-flex"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Nav Groups */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5" aria-label="Main navigation">
        {navGroups.map((group) => {
          const visibleItems = group.items.filter((item) =>
            hasPermission(activeRole, item.key, 'view')
          );
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.title}>
              {(!collapsed || isMobile) && (
                <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-steel-400">
                  {group.title}
                </div>
              )}
              <div className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/'}
                      onClick={() => setMobileOpen(false)}
                      title={collapsed && !isMobile ? item.label : undefined}
                      className={({ isActive }) =>
                        `flex items-center gap-3 px-2.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                          isActive
                            ? 'bg-accent-600 text-white shadow-sm'
                            : 'text-steel-300 hover:bg-midnight-800 hover:text-white'
                        } ${collapsed && !isMobile ? 'justify-center' : ''}`
                      }
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      {(!collapsed || isMobile) && (
                        <>
                          <span className="flex-1 truncate">{item.label}</span>
                          {item.badge !== undefined && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-midnight-950/50 text-accent-200">
                              {item.badge}
                            </span>
                          )}
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Footer Attribution */}
      <div className="p-3 border-t border-midnight-700/80 shrink-0">
        {!collapsed || isMobile ? (
          <div className="px-2 py-2 rounded-lg bg-midnight-800/70 border border-midnight-700/70">
            <div className="text-[11px] font-medium text-steel-200">
              Powered by <span className="font-semibold text-white">Legendary One</span>
            </div>
            <div className="text-[10px] text-steel-400 mt-0.5 truncate">
              {settings.tagline}
            </div>
          </div>
        ) : (
          <div className="text-[10px] font-bold text-center text-accent-400" title="Powered by Legendary One">
            L1
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-steel-50 dark:bg-midnight-950 text-midnight-950 dark:text-steel-100">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 border-r border-midnight-800 sticky top-0 h-screen ${
          collapsed ? 'w-[68px]' : 'w-64'
        }`}
      >
        {sidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full shadow-2xl">{sidebarContent(true)}</div>
          <div
            className="flex-1 bg-midnight-950/60"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="h-16 bg-white dark:bg-midnight-900 border-b border-steel-200 dark:border-midnight-700 px-4 lg:px-6 flex items-center justify-between gap-3 sticky top-0 z-30">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-steel-600 hover:bg-steel-100 dark:text-steel-300 dark:hover:bg-midnight-800"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Global Search */}
            <div ref={searchRef} className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-steel-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search sites, guards, roster, incidents, bills..."
                className="w-full pl-9 pr-3 py-1.5 rounded-lg text-sm bg-steel-50 dark:bg-midnight-800 border border-steel-200 dark:border-midnight-700 focus:outline-none focus:border-accent-500 focus:ring-2 focus:ring-accent-500/20"
                aria-label="Global search"
              />
              {searchFocused && searchQuery.trim().length > 0 && (
                <div className="absolute left-0 right-0 mt-1.5 bg-white dark:bg-midnight-900 border border-steel-200 dark:border-midnight-700 rounded-xl shadow-xl overflow-hidden z-40">
                  {searchResults.length === 0 ? (
                    <div className="px-4 py-3 text-xs text-steel-500">
                      No matching records for &ldquo;{searchQuery}&rdquo;
                    </div>
                  ) : (
                    <div className="divide-y divide-steel-100 dark:divide-midnight-800 max-h-72 overflow-y-auto">
                      {searchResults.map((res, idx) => (
                        <button
                          key={`${res.ref}-${idx}`}
                          type="button"
                          onClick={() => {
                            navigate(res.to);
                            setSearchQuery('');
                            setSearchFocused(false);
                          }}
                          className="w-full px-3.5 py-2.5 text-left hover:bg-steel-50 dark:hover:bg-midnight-800 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-midnight-950 dark:text-white truncate">
                              {res.label}
                            </div>
                            <div className="text-[11px] text-steel-500 truncate">{res.sub}</div>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="mono-ref">{res.ref}</span>
                            <div className="text-[10px] uppercase text-steel-400">{res.type}</div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Branch Filter */}
            <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-steel-50 dark:bg-midnight-800 border border-steel-200 dark:border-midnight-700">
              <MapPin className="w-3.5 h-3.5 text-accent-600 dark:text-accent-400" />
              <select
                value={settings.selectedBranchId}
                onChange={(e) => setSelectedBranch(e.target.value)}
                className="bg-transparent text-xs font-medium text-midnight-900 dark:text-steel-100 focus:outline-none cursor-pointer"
                aria-label="Filter by branch"
              >
                <option value="all" className="dark:bg-midnight-900">All Branches</option>
                {branches.filter((b) => b.active).map((b) => (
                  <option key={b.id} value={b.id} className="dark:bg-midnight-900">
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={() => setTheme(settings.theme === 'dark' ? 'light' : 'dark')}
              className="p-2 rounded-lg text-steel-600 hover:bg-steel-100 dark:text-steel-300 dark:hover:bg-midnight-800"
              aria-label="Toggle theme"
              title={`Switch to ${settings.theme === 'dark' ? 'light' : 'dark'} theme`}
            >
              {settings.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Notifications */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                className="relative p-2 rounded-lg text-steel-600 hover:bg-steel-100 dark:text-steel-300 dark:hover:bg-midnight-800"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifCount > 0 && (
                  <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-accent-500 ring-2 ring-white dark:ring-midnight-900" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-midnight-900 border border-steel-200 dark:border-midnight-700 rounded-xl shadow-xl z-40 overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-steel-200 dark:border-midnight-700 flex items-center justify-between">
                    <span className="text-xs font-semibold">Alerts & Reminders</span>
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="text-[11px] font-medium text-accent-600 hover:underline"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-steel-100 dark:divide-midnight-800">
                    {notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          markNotificationRead(n.id);
                          setNotifOpen(false);
                          navigate(n.link);
                        }}
                        className={`w-full px-4 py-3 text-left hover:bg-steel-50 dark:hover:bg-midnight-800 ${
                          !n.read ? 'bg-accent-50/40 dark:bg-accent-950/20' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-midnight-950 dark:text-white">
                            {n.title}
                          </span>
                          {!n.read && <span className="w-1.5 h-1.5 rounded-full bg-accent-500 shrink-0" />}
                        </div>
                        <p className="text-[11px] text-steel-600 dark:text-steel-400 mt-0.5 leading-snug">
                          {n.message}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Role Switcher / Profile */}
            <div ref={roleRef} className="relative">
              <button
                type="button"
                onClick={() => setRoleMenuOpen((o) => !o)}
                className="flex items-center gap-2 pl-2 pr-2.5 py-1.5 rounded-lg border border-steel-200 dark:border-midnight-700 hover:bg-steel-50 dark:hover:bg-midnight-800"
                aria-label="Switch demo role"
              >
                <div className="w-7 h-7 rounded-full bg-midnight-900 dark:bg-accent-600 text-white flex items-center justify-center text-xs font-bold">
                  <UserCheck className="w-3.5 h-3.5" />
                </div>
                <div className="hidden sm:block text-left leading-tight">
                  <div className="text-xs font-semibold text-midnight-950 dark:text-white">
                    {ROLE_META[activeRole].shortLabel}
                  </div>
                  <div className="text-[10px] text-steel-500">Demo Mode</div>
                </div>
              </button>
              {roleMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-white dark:bg-midnight-900 border border-steel-200 dark:border-midnight-700 rounded-xl shadow-xl z-40 overflow-hidden">
                  <div className="px-3.5 py-2.5 border-b border-steel-200 dark:border-midnight-700 bg-steel-50 dark:bg-midnight-800/60">
                    <div className="text-xs font-semibold text-midnight-950 dark:text-white">
                      {settings.activeUserAlias}
                    </div>
                    <div className="text-[10px] text-steel-500 mt-0.5">
                      Simulated frontend role switcher (not production security)
                    </div>
                  </div>
                  <div className="p-1.5">
                    {(Object.keys(ROLE_META) as UserRole[]).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => {
                          switchRole(r);
                          setRoleMenuOpen(false);
                        }}
                        className={`w-full px-3 py-2 rounded-lg text-left text-xs transition-colors ${
                          activeRole === r
                            ? 'bg-accent-50 text-accent-800 font-semibold dark:bg-accent-900/30 dark:text-accent-300'
                            : 'text-midnight-800 hover:bg-steel-50 dark:text-steel-200 dark:hover:bg-midnight-800'
                        }`}
                      >
                        <div>{ROLE_META[r].label}</div>
                        <div className="text-[10px] font-normal text-steel-500 line-clamp-1">
                          {ROLE_META[r].description}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Breadcrumb + Content */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          <div className="mb-4 flex items-center gap-1.5 text-xs text-steel-500 dark:text-steel-400 no-print">
            {breadcrumbs.map((bc, idx) => (
              <React.Fragment key={`${bc.to}-${idx}`}>
                {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-steel-400" />}
                {idx === breadcrumbs.length - 1 ? (
                  <span className="font-medium text-midnight-800 dark:text-steel-200">
                    {bc.label}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => navigate(bc.to)}
                    className="hover:text-accent-600 transition-colors"
                  >
                    {bc.label}
                  </button>
                )}
              </React.Fragment>
            ))}
            <span className="ml-auto hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-steel-200/70 dark:bg-midnight-800 text-[10px] font-medium text-steel-600 dark:text-steel-300">
              Local Demo Data • Browser Persistence
            </span>
          </div>
          {children}
        </main>
      </div>

      <ToastContainer />
    </div>
  );
};
