"use client";

import { createClient } from "@/lib/supabase/client";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { RadioItem } from "@radix-ui/react-dropdown-menu";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "@/hooks/use-theme";
import { type Theme } from "@/lib/theme";
import Link from "next/link";
import { useState } from "react";

export const THEMES = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "System", Icon: Monitor },
];

export function NavMenu({
  signedIn,
  role,
  trigger,
  side = "bottom",
  requests = 0,
  orders = 0,
}: {
  signedIn: boolean;
  role: string | null;
  requests?: number;
  orders?: number;
  trigger: React.ReactNode;
  side?: "top" | "bottom";
}) {
  const { theme, setTheme } = useTheme();

  const [loggingOut, setLoggingOut] = useState(false);
  const logout = async (e: Event) => {
    e.preventDefault();
    setLoggingOut(true);
    await createClient().auth.signOut();
    window.location.assign("/auth/login");
  };

  const themeItem = (
    <>
      <DropdownMenuLabel className="pb-1 text-xs font-medium text-muted-foreground">
        Theme
      </DropdownMenuLabel>
      <DropdownMenuRadioGroup
        value={theme}
        onValueChange={(v) => setTheme(v as Theme)}
        className="mx-1 mb-1 grid grid-cols-3 gap-1 rounded-lg bg-secondary p-1"
      >
        {THEMES.map(({ value, label, Icon }) => (
          <RadioItem
            key={value}
            value={value}
            onSelect={(e) => e.preventDefault()}
            className="flex cursor-default select-none flex-col items-center gap-1 rounded-md py-2 text-xs font-medium text-muted-foreground outline-none transition-colors focus:bg-accent focus:text-accent-foreground data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground"
          >
            <Icon className="size-4" />
            {label}
          </RadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </>
  );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent align="end" side={side} className="w-52">
        {signedIn ? (
          <>
            {role === "artist" && (
              <DropdownMenuItem asChild>
                <Link href="/posts/new">New post</Link>
              </DropdownMenuItem>
            )}
            {role === "artist" && (
              <DropdownMenuItem asChild>
                <Link href="/shop/new">New product</Link>
              </DropdownMenuItem>
            )}
            <DropdownMenuItem asChild>
              <Link href="/requests" className="justify-between">
                Requests
                {requests > 0 && (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-bold tabular-nums text-primary-foreground">
                    {requests}
                    <span className="sr-only"> waiting on you</span>
                  </span>
                )}
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/orders" className="justify-between">
                Orders
                {orders > 0 && (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-bold tabular-nums text-primary-foreground">
                    {orders}
                    <span className="sr-only"> waiting on you</span>
                  </span>
                )}
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/profile">Profile</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/settings">Settings</Link>
            </DropdownMenuItem>
            {!role && (
              <DropdownMenuItem asChild>
                <Link href="/onboarding">Finish setup</Link>
              </DropdownMenuItem>
            )}
            {role === "admin" && (
              <DropdownMenuItem asChild>
                <Link href="/staff">Staff</Link>
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            {themeItem}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={logout} disabled={loggingOut}>
              {loggingOut ? "Logging out…" : "Log out"}
            </DropdownMenuItem>
          </>
        ) : (
          <>
            <DropdownMenuItem asChild>
              <Link href="/auth/login">Log in</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/auth/sign-up">Sign up</Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {themeItem}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
