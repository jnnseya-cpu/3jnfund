'use client';

import { useState, useRef, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter } from '@/components/ui/sheet';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Input } from '@/components/ui/input';
import { Bot, Loader2, Send } from 'lucide-react';
import { useUser } from '@/lib/auth';
import { cn, getInitials } from '@/lib/utils';
import { nanoid } from 'nanoid';
import { useTranslation } from 'react-i18next';
import type { User as AppUser } from '@/lib/types';
import { callAiGateway } from '@/lib/api-frontend-services';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

/**
 * @fileOverview Intelligence OS Chatbot Interface.
 * Synchronized with the Centralized AI Gateway for monetized inference.
 * Instrumented with the V56 Institutional Assistant Directive.
 */

interface Message {
  id: string;
  role: 'user' | 'model';
  content: string;
}

export function Chatbot() {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([
    {
        id: '1',
        role: 'model',
        content: "Identity node recognized. Authorized OS Assistant active. How can I facilitate your capital cycle today?",
    }
  ]);
  const [isLoading, setIsLoading] = useState(false);
  const user = useUser();
  const { i18n } = useTranslation();
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  
  const appUser = user as AppUser | null;
  const role = appUser?.role || 'INVESTOR';

  useEffect(() => {
    if(scrollAreaRef.current){
        setTimeout(() => {
             if(scrollAreaRef.current) {
                scrollAreaRef.current.scrollTo({
                    top: scrollAreaRef.current.scrollHeight,
                    behavior: 'smooth'
                });
             }
        }, 100);
    }
  }, [messages]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInput(e.target.value);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!input.trim() || isLoading || !user) return;

    const userMessage: Message = { id: nanoid(), role: 'user', content: input };
    const currentMessages = [...messages, userMessage];
    setMessages(currentMessages);
    setInput('');
    setIsLoading(true);

    try {
        const history = currentMessages.map(m => ({ role: m.role, content: m.content }));
        
        const response = await callAiGateway({
              feature: "CHAT_ASSISTANT",
              prompt: "",
              context: {
                  history: history.slice(0, -1),
                  userRole: role,
                  language: i18n.language,
              }
        });

        const parsed = JSON.parse(response.result);
        const modelMessage: Message = { id: nanoid(), role: 'model', content: parsed.message || "Intelligence node latency detected. System in buffer." };
        setMessages((prev) => [...prev, modelMessage]);

    } catch (error: any) {
      console.error("OS_CHAT_FAULT:", error);
      const content = error.message === 'INSUFFICIENT_ACU_BALANCE' 
        ? "Operational Error: ACU credits depleted. Re-capitalize your node in the Wallet to resume inference."
        : "Communication Node Fault: Intelligence Layer unreachable. Check operational telemetry.";
        
      const errorMessage: Message = { id: nanoid(), role: 'model', content };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  if (!user) return null;
  
  const displayName = user.displayName || user.email || 'User';

  return (
    <>
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              className="fixed bottom-6 right-6 h-14 w-14 rounded-none shadow-2xl bg-[#020617] border-2 border-primary/20 hover:bg-primary transition-all group z-50"
              onClick={() => setIsOpen(true)}
            >
              <Bot className="h-7 w-7 text-primary group-hover:text-white" />
              <span className="sr-only">Open Intelligence Node</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent side="left" className="rounded-none border-2 border-primary/20 bg-white text-foreground p-3 max-w-[250px] shadow-2xl">
            <p className="text-[10px] font-black uppercase tracking-widest leading-relaxed">
                OS Assistant: fully understand the OS and support user accordigly before refering to the human support team.
            </p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>

      <Sheet open={isOpen} onOpenChange={setIsOpen}>
        <SheetContent className="flex flex-col bg-white rounded-none border-l-4 border-l-primary shadow-2xl">
          <SheetHeader className="border-b pb-4">
            <SheetTitle className="flex items-center gap-3 text-xs font-black uppercase tracking-[0.3em] text-primary">
              <Bot size={18} />
              Agentic Orchestrator
            </SheetTitle>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto -mr-6 pr-6" ref={scrollAreaRef}>
             <div className="space-y-6 py-8">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={cn(
                    'flex items-start gap-3',
                    message.role === 'user' && 'flex-row-reverse'
                  )}
                >
                  <Avatar className="h-8 w-8 rounded-none border border-primary/10">
                    {message.role === 'model' ? (
                       <AvatarFallback className="bg-primary text-white rounded-none text-[10px] font-black">OS</AvatarFallback>
                    ) : (
                      <>
                        <AvatarImage src={user.avatarUrl || ''} alt={displayName} className="rounded-none" />
                        <AvatarFallback className="rounded-none">{getInitials(displayName)}</AvatarFallback>
                      </>
                    )}
                  </Avatar>
                  <div
                    className={cn(
                      'p-4 text-xs font-bold uppercase tracking-tight leading-relaxed max-w-[85%] rounded-none',
                      message.role === 'user'
                        ? 'bg-primary text-white shadow-xl'
                        : 'bg-secondary/30 border border-primary/5 italic opacity-80'
                    )}
                  >
                    {message.content}
                  </div>
                </div>
              ))}
              {isLoading && (
                 <div className="flex items-start gap-3">
                     <div className="h-8 w-8 bg-primary/20 flex items-center justify-center"><Loader2 className="h-4 w-4 animate-spin text-primary" /></div>
                     <div className="h-10 w-20 bg-secondary/20 border border-primary/5 animate-pulse" />
                 </div>
              )}
            </div>
          </div>
          <SheetFooter className="pt-4 border-t">
            <form onSubmit={handleSubmit} className="relative w-full">
              <Input
                value={input}
                onChange={handleInputChange}
                placeholder="TRANSMIT COMMAND..."
                className="pr-12 h-12 rounded-none border-2 border-primary/10 bg-secondary/5 text-[10px] font-black tracking-widest focus-visible:ring-primary"
                disabled={isLoading}
              />
              <Button
                type="submit"
                size="icon"
                variant="ghost"
                className="absolute right-1 top-1/2 -translate-y-1/2 h-10 w-10 text-primary"
                disabled={isLoading || !input.trim()}
              >
                <Send className="h-5 w-5" />
              </Button>
            </form>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </>
  );
}
