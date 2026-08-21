'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  BellRing,
  Boxes,
  CalendarClock,
  Car,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  ClipboardPen,
  FileSpreadsheet,
  FileText,
  HardHat,
  LayoutDashboard,
  LayoutGrid,
  Package,
  Receipt,
  ShieldCheck,
  ShoppingCart,
  Calculator,
  UserCog,
  History,
  BarChart3,
  Tag,
  Truck,
  Users,
  Wallet,
  Wrench,
  Settings,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}
interface NavGroup {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  items: NavItem[];
}

const dashboard: NavItem = { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard };

const groups: NavGroup[] = [
  {
    label: 'Customers',
    icon: Users,
    items: [
      { href: '/customers', label: 'Customers', icon: Users },
      { href: '/engagement', label: 'Engagement', icon: BellRing },
      { href: '/vehicles', label: 'Vehicles', icon: Car },
    ],
  },
  {
    label: 'Service',
    icon: Wrench,
    items: [
      { href: '/appointments', label: 'Appointments', icon: CalendarClock },
      { href: '/check-in', label: 'Check-In', icon: ClipboardPen },
      { href: '/work-orders', label: 'Work Orders', icon: ClipboardList },
      { href: '/workflow', label: 'Workflow Board', icon: Activity },
      { href: '/bays', label: 'Workshop Bays', icon: LayoutGrid },
      { href: '/inspections', label: 'Inspections', icon: ClipboardCheck },
      { href: '/technicians', label: 'Technicians', icon: HardHat },
    ],
  },
  {
    label: 'Catalog & Stock',
    icon: Package,
    items: [
      { href: '/services', label: 'Services', icon: Package },
      { href: '/packages', label: 'Packages', icon: Boxes },
      { href: '/inventory', label: 'Inventory', icon: Boxes },
      { href: '/suppliers', label: 'Suppliers', icon: Truck },
    ],
  },
  {
    label: 'Sales & Billing',
    icon: Receipt,
    items: [
      { href: '/pos', label: 'Point of Sale', icon: ShoppingCart },
      { href: '/sales-history', label: 'Sales History', icon: History },
      { href: '/estimates', label: 'Estimates', icon: FileSpreadsheet },
      { href: '/invoices', label: 'Invoices', icon: Receipt },
      { href: '/warranties', label: 'Warranties', icon: ShieldCheck },
      { href: '/promotions', label: 'Promotions', icon: Tag },
      { href: '/cash-register', label: 'Cash Register', icon: Wallet },
    ],
  },
  {
    label: 'Management',
    icon: Calculator,
    items: [
      { href: '/employees', label: 'Employees', icon: UserCog },
      { href: '/accounting', label: 'Accounting', icon: Calculator },
      { href: '/reports', label: 'Reports', icon: FileText },
      { href: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

function groupForPath(pathname: string): string | null {
  for (const g of groups) {
    if (g.items.some((i) => pathname === i.href || pathname.startsWith(`${i.href}/`))) {
      return g.label;
    }
  }
  return null;
}

export function Sidebar({
  onNavigate,
  alwaysExpanded = false,
}: {
  onNavigate?: () => void;
  /** The mobile drawer is always full width; only the desktop rail collapses. */
  alwaysExpanded?: boolean;
}) {
  const pathname = usePathname();
  const [hovered, setHovered] = useState(false);
  const [open, setOpen] = useState<Record<string, boolean>>(() => {
    const active = groupForPath(pathname);
    return active ? { [active]: true } : {};
  });

  // Expanded on hover, or on keyboard focus so the rail is reachable without a mouse.
  const expanded = alwaysExpanded || hovered;

  const toggle = (label: string) => setOpen((o) => ({ ...o, [label]: !o[label] }));
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <aside
      onMouseEnter={() => !alwaysExpanded && setHovered(true)}
      onMouseLeave={() => !alwaysExpanded && setHovered(false)}
      onFocusCapture={() => !alwaysExpanded && setHovered(true)}
      onBlurCapture={(e) => {
        // Only collapse once focus has left the rail entirely.
        if (!alwaysExpanded && !e.currentTarget.contains(e.relatedTarget as Node)) {
          setHovered(false);
        }
      }}
      className={cn(
        'flex h-full flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200 ease-out',
        expanded ? 'w-64' : 'w-[4.5rem]',
      )}
    >
      <div
        className={cn(
          'flex h-16 shrink-0 items-center gap-2.5 border-b border-sidebar-border',
          expanded ? 'px-5' : 'justify-center px-0',
        )}
      >
        <div className="brand-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white">
          <Wrench className="h-5 w-5" />
        </div>
        {expanded && (
          <div className="flex flex-col overflow-hidden leading-none">
            <span className="whitespace-nowrap text-lg font-bold tracking-tight text-white">VSMS</span>
            <span className="mt-0.5 whitespace-nowrap text-[10px] uppercase tracking-[0.18em] text-sidebar-muted">
              Auto Care
            </span>
          </div>
        )}
      </div>

      <nav className="no-scrollbar flex-1 space-y-0.5 overflow-y-auto p-3" aria-label="Main navigation">
        {/* Dashboard (standalone) */}
        <Link
          href={dashboard.href}
          onClick={onNavigate}
          title={expanded ? undefined : dashboard.label}
          aria-current={isActive(dashboard.href) ? 'page' : undefined}
          className={cn(
            'relative flex items-center rounded-lg py-2.5 text-sm font-medium transition-colors',
            expanded ? 'gap-3 px-3' : 'justify-center px-0',
            isActive(dashboard.href)
              ? 'bg-sidebar-active text-sidebar-active-foreground before:absolute before:left-0 before:top-1/2 before:h-5 before:w-1 before:-translate-y-1/2 before:rounded-r-full before:bg-primary'
              : 'text-sidebar-foreground hover:bg-sidebar-active/60 hover:text-white',
          )}
        >
          <LayoutDashboard className="h-[18px] w-[18px] shrink-0" />
          {expanded && <span className="truncate">{dashboard.label}</span>}
        </Link>

        {/* Collapsible groups */}
        {groups.map((group) => {
          const isOpen = open[group.label] ?? false;
          const groupActive = group.items.some((i) => isActive(i.href));
          const GroupIcon = group.icon;
          return (
            <div key={group.label} className="pt-1">
              <button
                type="button"
                onClick={() => toggle(group.label)}
                title={expanded ? undefined : group.label}
                aria-expanded={expanded ? isOpen : undefined}
                className={cn(
                  'relative flex w-full items-center rounded-lg py-2.5 text-sm font-medium transition-colors',
                  expanded ? 'gap-3 px-3' : 'justify-center px-0',
                  groupActive
                    ? 'text-white'
                    : 'text-sidebar-foreground hover:bg-sidebar-active/60 hover:text-white',
                  // Collapsed, the rail is the only cue for which section you are in.
                  !expanded &&
                    groupActive &&
                    'bg-sidebar-active before:absolute before:left-0 before:top-1/2 before:h-5 before:w-1 before:-translate-y-1/2 before:rounded-r-full before:bg-primary',
                )}
              >
                <GroupIcon className="h-[18px] w-[18px] shrink-0" />
                {expanded && (
                  <>
                    <span className="flex-1 truncate text-left">{group.label}</span>
                    <ChevronDown
                      className={cn(
                        'h-4 w-4 shrink-0 text-sidebar-muted transition-transform',
                        isOpen ? 'rotate-180' : '',
                      )}
                    />
                  </>
                )}
              </button>
              {expanded && isOpen && (
                <div className="ml-4 mt-0.5 space-y-0.5 border-l border-sidebar-border pl-3">
                  {group.items.map(({ href, label, icon: Icon }) => {
                    const active = isActive(href);
                    return (
                      <Link
                        key={href}
                        href={href}
                        onClick={onNavigate}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors',
                          active
                            ? 'bg-sidebar-active font-medium text-sidebar-active-foreground'
                            : 'text-sidebar-foreground hover:bg-sidebar-active/60 hover:text-white',
                        )}
                      >
                        <Icon
                          className={cn(
                            'h-4 w-4 shrink-0',
                            active ? 'text-primary' : 'text-sidebar-muted',
                          )}
                        />
                        <span className="truncate">{label}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div
        className={cn(
          'shrink-0 border-t border-sidebar-border py-4 text-[11px] text-sidebar-muted',
          expanded ? 'px-5' : 'px-2 text-center',
        )}
      >
        {expanded ? 'VSMS v0.2 · Workshop Edition' : 'v0.2'}
      </div>
    </aside>
  );
}
