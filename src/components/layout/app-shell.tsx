"use client";

import * as React from "react";
import Link from "next/link";
import { Menu, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { useAppStore } from "@/store/app-store";
import { LoadingPage } from "@/components/layout/loading-block";
import { cn } from "@/lib/utils";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { state, ready } = useAppStore();
  const [open, setOpen] = React.useState(false);

  if (!ready) {
    return <LoadingPage />;
  }

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[16.5rem_1fr]">
      <aside className="hidden border-r border-sidebar-border bg-sidebar text-sidebar-foreground lg:flex lg:flex-col">
        <div className="flex items-center gap-3 border-b border-sidebar-border px-4 py-5">
          <div className="flex size-10 items-center justify-center rounded-md bg-sidebar-primary font-display text-sm font-bold text-sidebar-primary-foreground">
            {state.settings.logoInitials || "CL"}
          </div>
          <div className="min-w-0">
            <Link href="/dashboard" className="font-display text-lg font-semibold tracking-tight">
              Craftline
            </Link>
            <p className="truncate text-xs text-sidebar-foreground/70">{state.settings.name}</p>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto py-3">
          <SidebarNav />
        </div>
        <div className="border-t border-sidebar-border px-4 py-3 text-xs text-sidebar-foreground/60">
          <div className="flex items-center gap-1.5">
            <Sparkles className="size-3.5 text-sidebar-primary" />
            Shop floor ready
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-border/80 bg-background/90 px-4 py-3 backdrop-blur-sm lg:px-6">
          <div className="flex items-center gap-2 lg:hidden">
            <Sheet open={open} onOpenChange={setOpen}>
              <SheetTrigger asChild>
                <Button variant="outline" size="icon" aria-label="Open navigation">
                  <Menu className="size-4" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 bg-sidebar p-0 text-sidebar-foreground">
                <SheetHeader className="border-b border-sidebar-border px-4 py-4 text-left">
                  <SheetTitle className="font-display text-sidebar-foreground">Craftline</SheetTitle>
                </SheetHeader>
                <SidebarNav onNavigate={() => setOpen(false)} />
              </SheetContent>
            </Sheet>
            <Link href="/dashboard" className="font-display text-lg font-semibold">
              Craftline
            </Link>
          </div>

          <div className="hidden min-w-0 lg:block">
            <p className="truncate text-sm text-muted-foreground">
              {state.settings.tagline || "Workshop operations"}
            </p>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <div
              className={cn(
                "hidden rounded-md border border-border/70 bg-card/80 px-3 py-1.5 text-xs text-muted-foreground sm:block"
              )}
            >
              {state.jobs.filter((j) =>
                ["in_production", "finishing", "ready"].includes(j.status)
              ).length}{" "}
              active on floor
            </div>
            <div className="flex size-8 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
              {state.settings.logoInitials || "CL"}
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-5 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
