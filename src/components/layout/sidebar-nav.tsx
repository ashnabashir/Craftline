"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Boxes,
  ClipboardList,
  Clock,
  FileText,
  Hammer,
  LayoutDashboard,
  Receipt,
  Settings,
  Truck,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { NAV_ITEMS } from "@/domain/constants";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  LayoutDashboard,
  Users,
  Hammer,
  Boxes,
  FileText,
  Receipt,
  Clock,
  Wallet,
  Truck,
  ClipboardList,
  BarChart3,
  Settings,
};

export function SidebarNav({
  onNavigate,
  variant = "sidebar",
}: {
  onNavigate?: () => void;
  variant?: "sidebar" | "sheet";
}) {
  const pathname = usePathname();

  return (
    <nav className="flex flex-col gap-0.5 px-2 py-2" aria-label="Main">
      {NAV_ITEMS.map((item) => {
        const Icon = ICONS[item.icon] ?? LayoutDashboard;
        const active =
          pathname === item.href ||
          (item.href !== "/dashboard" && pathname.startsWith(item.href));
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              "group flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors duration-150",
              variant === "sidebar"
                ? active
                  ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-sm"
                  : "text-sidebar-foreground/80 hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground"
                : active
                  ? "bg-primary text-primary-foreground"
                  : "text-foreground/80 hover:bg-secondary"
            )}
          >
            <Icon
              className={cn(
                "size-4 shrink-0 transition-transform duration-150",
                active && "scale-105"
              )}
            />
            <span>{item.label}</span>
            {active && variant === "sidebar" ? (
              <span className="ml-auto h-1.5 w-1.5 rounded-full bg-sidebar-primary" />
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
