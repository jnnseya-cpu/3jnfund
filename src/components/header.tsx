
'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/logo';
import { UserNav } from '@/components/user-nav';
import { useUser } from '@/firebase';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ChevronDown, Sun, Moon, Globe } from 'lucide-react';
import { useEffect, useState } from 'react';

export default function Header() {
  const user = useUser();
  const [theme, setTheme] = useState<'light' | 'dark' | 'system'>('system');
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
    const storedTheme = localStorage.getItem('theme') as 'light' | 'dark' | null;
    const systemIsDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

    if (storedTheme) {
      setTheme(storedTheme);
      document.documentElement.classList.toggle('dark', storedTheme === 'dark');
    } else {
      setTheme(systemIsDark ? 'dark' : 'light');
      document.documentElement.classList.toggle('dark', systemIsDark);
    }
  }, []);

  const toggleTheme = () => {
    setTheme(prevTheme => {
        const newTheme = prevTheme === 'dark' ? 'light' : 'dark';
        localStorage.setItem('theme', newTheme);
        document.documentElement.classList.toggle('dark', newTheme === 'dark');
        return newTheme;
    });
  }

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container mx-auto px-6 flex h-16 items-center">
        <div className="mr-4 flex">
          <Link href="/" className="mr-8 flex items-center space-x-2">
            <Logo />
          </Link>
          <nav className="hidden md:flex items-center space-x-8 text-[11px] font-black uppercase tracking-[0.2em]">
            <Link href="/explore" className="transition-colors hover:text-primary text-foreground/60">
              Explore Projects
            </Link>
            
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="transition-colors hover:text-primary text-foreground/60 px-0 h-auto font-black text-[11px] uppercase tracking-[0.2em]">
                  Learn Hub
                  <ChevronDown className="relative top-[1px] ml-1 h-3 w-3" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="rounded-none border-2 shadow-2xl">
                <DropdownMenuItem className="text-[10px] font-black uppercase" asChild>
                  <Link href="/learn?tab=overview">OS Architecture</Link>
                </DropdownMenuItem>
                <DropdownMenuItem className="text-[10px] font-black uppercase" asChild>
                  <Link href="/learn?tab=for-investors">Yield Classes</Link>
                </DropdownMenuItem>
                 <DropdownMenuItem className="text-[10px] font-black uppercase" asChild>
                  <Link href="/learn?tab=for-owners">Founder Guard</Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <Link href="/about" className="transition-colors hover:text-primary text-foreground/60">
              The OS
            </Link>
          </nav>
        </div>
        <div className="flex flex-1 items-center justify-end space-x-6">
          {user ? (
            <UserNav />
          ) : (
            <>
              <Button variant="ghost" asChild className="font-black text-[10px] uppercase tracking-widest">
                <Link href="/quick-login">Authorize Access</Link>
              </Button>
              <Button asChild className="rounded-none font-black text-[10px] uppercase tracking-widest h-10 px-6">
                <Link href="/signup">Register Node</Link>
              </Button>
            </>
          )}
           {isClient && (
            <Button variant="ghost" size="icon" onClick={toggleTheme} className="opacity-40 hover:opacity-100">
                <Sun className="h-4 w-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
                <Moon className="absolute h-4 w-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
                <span className="sr-only">Toggle theme</span>
            </Button>
           )}
        </div>
      </div>
    </header>
  );
}
