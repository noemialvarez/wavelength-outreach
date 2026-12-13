import { createFileRoute, Outlet, redirect, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated")({
  // The session lives in the browser, so this gate runs there only.
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
  },
  component: AppLayout,
});

function AppLayout() {
  const mainRef = useRef<HTMLElement>(null);
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  // The page area scrolls (not the browser window), so go back to the top when changing page.
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <SidebarProvider>
      {/* Fixed to the window's height, with the sidebar staying put and only the page area scrolling.
          That way anything "stuck to the bottom" of the page area (like a wide table's horizontal
          scrollbar) is stuck to the bottom of the window, wherever you are on the page. */}
      <div className="flex h-screen w-full overflow-hidden">
        <AppSidebar />
        <main ref={mainRef} className="flex-1 overflow-y-auto bg-background">
          <Outlet />
        </main>
      </div>
    </SidebarProvider>
  );
}
