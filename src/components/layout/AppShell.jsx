import { useState } from "react";
import { Sidebar, SidebarBrand, SidebarFooter, SidebarNav } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { Sheet, SheetContent } from "@/components/ui/sheet";

/** Fixed sidebar on desktop, slide-over navigation on small screens. */
export function AppShell({ children, controls }) {
  const [navOpen, setNavOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background">
      <Sidebar />
      <Sheet open={navOpen} onOpenChange={setNavOpen}>
        <SheetContent side="left" className="flex w-[260px] flex-col gap-0 border-r border-sidebar-border bg-sidebar p-0">
          <SidebarBrand onClose={() => setNavOpen(false)} />
          <SidebarNav onNavigate={() => setNavOpen(false)} />
          <SidebarFooter />
        </SheetContent>
      </Sheet>
      <div className="md:pl-[232px]">
        <Topbar onOpenNav={() => setNavOpen(true)} controls={controls} />
        <main className="mx-auto w-full max-w-[1680px] px-3 py-4 lg:px-5">{children}</main>
      </div>
    </div>
  );
}