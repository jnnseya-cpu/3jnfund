
'use client';

import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { MoreHorizontal, PlusCircle, UserPlus, Loader2, ShieldCheck, Mail, ShieldAlert } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { getInitials } from '@/lib/utils';
import type { User, UserRole } from '@3jn/shared/types';
import { useToast } from '@/hooks/use-toast';
import { adminListAllUsers } from '@/lib/api-frontend-services';
import { useT } from '@/lib/i18n';

/**
 * @fileOverview Institutional Team Management Hub V60.
 * Full-cycle stakeholder administration and role assignment.
 * Remediated: Closed SelectContent tags.
 */

const inviteAdminSchema = z.object({
  name: z.string().min(2, { message: 'Full name required.' }),
  email: z.string().email({ message: 'Valid email required.' }),
  role: z.enum(['ADMIN', 'SUPER_ADMIN', 'COMPLIANCE_OFFICER', 'SUPPORT', 'ACCOUNTING_OPERATOR']),
});

type InviteAdminValues = z.infer<typeof inviteAdminSchema>;

export default function UserManagementPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [isInviteDialogOpen, setIsInviteDialogOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();
  const t = useT();

  async function fetchUsers() {
    setLoading(true);
    try {
      const data = await adminListAllUsers();
      setUsers(data.users || []);
    } catch (error) {
      console.error("OS_USER_FETCH_FAULT:", error);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { fetchUsers(); }, []);

  const form = useForm<InviteAdminValues>({
    resolver: zodResolver(inviteAdminSchema),
    defaultValues: { name: '', email: '', role: 'SUPPORT' },
  });

  async function handleInvite(data: InviteAdminValues) {
    toast({ title: t('Invite Queued'), description: t('{name} authorized for {role} access.', { name: data.name, role: data.role }) });
    setIsInviteDialogOpen(false);
    form.reset();
  }

  return (
    <div className="space-y-10">
      <CardHeader className="p-0">
        <div className="flex items-center gap-3 mb-2">
            <ShieldCheck className="text-primary h-5 w-5" />
            <span className="text-xs font-bold text-primary">{t('Identity Management')}</span>
        </div>
        <CardTitle className="text-4xl font-bold">{t('Team & Stakeholders')}</CardTitle>
      </CardHeader>

      <Card className="border-primary/10 shadow-2xl overflow-hidden">
        <CardHeader className="border-b bg-secondary/5 py-4 px-8 flex flex-row items-center justify-between">
            <CardTitle className="text-xs font-bold">{t('Stakeholder Registry')}</CardTitle>
            <Dialog open={isInviteDialogOpen} onOpenChange={setIsInviteDialogOpen}>
                <DialogTrigger asChild><Button size="sm" className="font-bold text-xs h-9 px-4"><UserPlus className="mr-2 h-4 w-4" /> {t('Invite Admin')}</Button></DialogTrigger>
                <DialogContent className="max-w-md">
                    <DialogHeader><DialogTitle className="font-bold">{t('Authorize Admin Access')}</DialogTitle></DialogHeader>
                    <Form {...form}><form onSubmit={form.handleSubmit(handleInvite)} className="space-y-6 pt-6">
                        <FormField control={form.control} name="name" render={({ field }) => (<FormItem><FormLabel className="text-xs font-bold">{t('Full Legal Name')}</FormLabel><FormControl><Input {...field} className="h-11 border-2" /></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={form.control} name="email" render={({ field }) => (<FormItem><FormLabel className="text-xs font-bold">{t('Email')}</FormLabel><FormControl><Input {...field} className="h-11 border-2" /></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={form.control} name="role" render={({ field }) => (
                            <FormItem><FormLabel className="text-xs font-bold">{t('Role')}</FormLabel><Select onValueChange={field.onChange} defaultValue={field.value}><FormControl><SelectTrigger className="h-11 border-2"><SelectValue /></SelectTrigger></FormControl><SelectContent>
                                <SelectItem value="ADMIN">ADMIN</SelectItem>
                                <SelectItem value="COMPLIANCE_OFFICER">COMPLIANCE</SelectItem>
                                <SelectItem value="ACCOUNTING_OPERATOR">ACCOUNTING</SelectItem>
                                <SelectItem value="SUPPORT">SUPPORT</SelectItem>
                            </SelectContent></Select></FormItem>
                        )} />
                        <Button type="submit" className="w-full h-12 font-bold text-xs">{t('Deploy Invitation')}</Button>
                    </form></Form>
                </DialogContent>
            </Dialog>
        </CardHeader>
        <CardContent className="p-0">
            <Table>
            <TableHeader className="bg-muted/50"><TableRow>
                <TableHead className="text-xs font-bold pl-8">{t('Stakeholder')}</TableHead>
                <TableHead className="text-xs font-bold">{t('Role Alignment')}</TableHead>
                <TableHead className="text-xs font-bold">{t('Identity')}</TableHead>
                <TableHead className="text-xs font-bold text-center pr-8">{t('Actions')}</TableHead>
            </TableRow></TableHeader>
            <TableBody>
                {loading ? (
                    <TableRow><TableCell colSpan={4} className="text-center h-48"><Loader2 className="animate-spin mx-auto text-primary" /></TableCell></TableRow>
                ) : users.length > 0 ? users.map((u) => (
                    <TableRow key={u.id} className="hover:bg-primary/5 transition-colors">
                        <TableCell className="pl-8 py-4">
                            <div className="flex items-center gap-4">
                                <Avatar className="h-10 w-10 border-2 border-primary/5">
                                    <AvatarImage src={u.avatarUrl} />
                                    <AvatarFallback className="bg-secondary font-bold">{getInitials(u.name)}</AvatarFallback>
                                </Avatar>
                                <div>
                                    <div className="font-bold text-xs">{u.name}</div>
                                    <div className="text-xs font-bold text-muted-foreground">{u.email}</div>
                                </div>
                            </div>
                        </TableCell>
                        <TableCell><Badge variant="secondary" className="text-xs font-bold">{u.role}</Badge></TableCell>
                        <TableCell><Badge variant={u.kycStatus === 'passed' ? 'default' : 'outline'} className="text-xs font-bold">{u.kycStatus || 'NOT_STARTED'}</Badge></TableCell>
                        <TableCell className="text-center pr-8">
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild><Button variant="ghost" size="icon"><MoreHorizontal size={16}/></Button></DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="border-2 shadow-2xl">
                                    <DropdownMenuItem className="text-xs font-bold"><Mail className="mr-2 h-3 w-3"/> {t('Re-notify')}</DropdownMenuItem>
                                    <DropdownMenuItem className="text-xs font-bold"><ShieldAlert className="mr-2 h-3 w-3"/> {t('Adjust Authorization')}</DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem className="text-xs font-bold text-red-600">{t('Deactivate')}</DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </TableCell>
                    </TableRow>
                )) : (<TableRow><TableCell colSpan={4} className="h-48 text-center text-xs font-bold opacity-30">{t('No stakeholder synchronized.')}</TableCell></TableRow>)}
            </TableBody>
            </Table>
        </CardContent>
      </Card>
    </div>
  );
}
