'use client';

import { useTheme } from 'next-themes';
import { useRouter } from 'next/navigation';
import { LogOut, Menu, Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/store/auth';
import { toast } from '@/store/toast';
import { Clock } from './clock';
import { OfflineIndicator } from './offline-indicator';
import { NotificationBell } from './notification-bell';

export function Topbar({ onMenu }: { onMenu: () => void }) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  function handleLogout() {
    logout();
    toast.info('Signed out');
    router.replace('/login');
  }

  return (
    <header className="flex h-16 shrink-0 items-center justify-between border-b border-border bg-card px-4 md:px-6">
      <Button variant="ghost" size="icon" className="md:hidden" onClick={onMenu} aria-label="Open menu">
        <Menu className="h-5 w-5" />
      </Button>
      <Clock />
      <div className="flex items-center gap-3">
        <OfflineIndicator />
        <NotificationBell />
        <Button
          variant="ghost"
          size="icon"
          aria-label="Toggle theme"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        >
          {mounted && theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </Button>
        <div className="hidden text-right sm:block">
          <div className="text-sm font-medium">
            {user ? `${user.firstName} ${user.lastName}` : 'User'}
          </div>
          <div className="text-xs text-muted-foreground">{user?.role.replace(/_/g, ' ')}</div>
        </div>
        <Button variant="outline" size="icon" onClick={handleLogout} aria-label="Log out">
          <LogOut className="h-4 w-4" />
        </Button>
      </div>
    </header>
  );
}
