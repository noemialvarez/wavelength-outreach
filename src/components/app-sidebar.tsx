import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Radar, Mail, Activity, UserCheck, LogOut } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import logoUrl from "@/assets/logo.png";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@/components/ui/sidebar";

type NavItem = {
  title: string;
  url: string;
  icon: typeof Radar;
  children?: { title: string; url: string }[];
};

const items: NavItem[] = [
  {
    title: "Lead Discovery",
    url: "/lead-discovery",
    icon: Radar,
    children: [
      { title: "By news sources", url: "/lead-discovery/news-sources" },
      { title: "Leads Results", url: "/lead-discovery/results" },
      { title: "News source results", url: "/lead-discovery/news-results" },
    ],
  },
  { title: "LinkedIn Engagement", url: "/linkedin-engagement", icon: UserCheck },
  {
    title: "Outreach",
    url: "/email-outreach",
    icon: Mail,
    children: [
      { title: "Email Outreach", url: "/email-outreach" },
      { title: "LinkedIn outreach", url: "/linkedin-outreach" },
    ],
  },
  { title: "Campaign Monitor", url: "/sequence-monitor", icon: Activity },
];

export function AppSidebar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setEmail(data.session?.user.email ?? ""));
  }, []);

  const signOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  };

  return (
    <Sidebar collapsible="none" className="border-r-0">
      <SidebarHeader className="px-4 py-5">
        <div className="flex flex-col items-center gap-3">
          <img src={logoUrl} alt="InsightSphere" className="h-10 w-auto" />
          <span className="text-sm font-semibold tracking-wide text-sidebar-foreground">
            Outreach Hub
          </span>
        </div>
      </SidebarHeader>
      <SidebarContent className="px-2">
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {items.map((item) => {
                // A parent with sub-items is only active on its own page; the sub-item
                // highlights itself.
                const active = item.children
                  ? pathname === item.url
                  : pathname.startsWith(item.url);
                return (
                  <SidebarMenuItem key={item.url}>
                    <SidebarMenuButton asChild isActive={active} className="h-10">
                      <Link to={item.url} className="flex items-center gap-3">
                        <item.icon className="h-4 w-4" />
                        <span className="text-sm">{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                    {item.children && (
                      <SidebarMenuSub>
                        {item.children.map((child) => (
                          <SidebarMenuSubItem key={child.url}>
                            <SidebarMenuSubButton asChild isActive={pathname === child.url}>
                              <Link to={child.url}>
                                <span>{child.title}</span>
                              </Link>
                            </SidebarMenuSubButton>
                          </SidebarMenuSubItem>
                        ))}
                      </SidebarMenuSub>
                    )}
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="px-4 py-4">
        {email && <p className="truncate text-xs text-sidebar-foreground/70">{email}</p>}
        <button
          type="button"
          onClick={signOut}
          className="flex items-center gap-2 text-sm text-sidebar-foreground hover:underline"
        >
          <LogOut className="h-4 w-4" /> Sign out
        </button>
      </SidebarFooter>
    </Sidebar>
  );
}
