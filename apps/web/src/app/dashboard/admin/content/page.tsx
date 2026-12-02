
'use client'

import { useEffect, useState } from 'react';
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
import { MoreHorizontal, PlusCircle, Trash2, Eye, Edit, Bot, Loader2, Send, CloudOff } from 'lucide-react';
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
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import type { GenerateBlogPostOutput } from '@3jn/shared/ai-contracts';
import type { BlogPost } from '@3jn/shared/types';
import { projectCategories } from '@/lib/data';
import { Input } from '@/components/ui/input';
import ReactMarkdown from 'react-markdown';
import { runAiFeature } from '@/lib/api-frontend-services';
import { apiRequest } from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';
import { localeOf } from '@3jn/shared/i18n';


const TOPIC_BUCKETS = [
    "equity crowdfunding explained: how to invest in startups worldwide",
    "revenue-share (royalty) crowdfunding explained",
    "how small investors can build a diversified startup portfolio with 3JN Fund",
    "how founders raise capital through crowdfunding, step by step",
    "how to read a crowdfunding deal: terms, risks and AI risk ratings",
    "SME funding gaps in fast-growing markets, from Africa to Asia and Latin America",
    "diaspora investing: backing businesses back home through crowdfunding",
    "beginner’s guide to revenue-share investing"
];

const makeGenerateFormSchema = (t: (text: string) => string) => z.object({
  topic: z.string().min(1, t("Please select a topic.")),
  language: z.enum(['en', 'fr', 'es']),
});

type GenerateFormValues = z.infer<ReturnType<typeof makeGenerateFormSchema>>;


/** An article as the server stores it. */
type ServerPost = {
  id: string; slug: string; language: string; title: string; metaTitle: string; metaDescription: string; keywords: string[];
  excerpt: string; contentMarkdown: string; heroImageUrl: string | null; status: 'draft' | 'published'; publishedAt: string | null; createdAt: string; updatedAt: string;
};
const fromServer = (p: ServerPost): BlogPost => ({
  id: p.id,
  title: p.title,
  slug: p.slug,
  language: p.language as BlogPost['language'],
  meta_title: p.metaTitle,
  meta_description: p.metaDescription,
  keywords: p.keywords,
  canonical_url: `/blog/${p.slug}`,
  excerpt: p.excerpt,
  content_markdown: p.contentMarkdown,
  hero_image_url: p.heroImageUrl ?? '/images/placeholder.png',
  hero_image_hint: 'blog abstract',
  status: p.status,
  published_at: p.publishedAt ?? undefined,
  primary_keyword: p.keywords[0] ?? '',
  secondary_keywords: p.keywords.slice(1),
  createdAt: p.createdAt,
  updatedAt: p.updatedAt,
});

export default function ContentManagementPage() {
  const [blogPosts, setBlogPosts] = useState<BlogPost[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isGenerateDialogOpen, setIsGenerateDialogOpen] = useState(false);
  const { toast } = useToast();
  const { t, lang } = useI18n();
  const locale = localeOf(lang);

  // Articles are saved on the server, so drafts and published posts survive reloads.
  useEffect(() => {
    apiRequest<{ posts: ServerPost[] }>('/admin/blog')
      .then((r) => setBlogPosts(r.posts.map(fromServer)))
      .catch(() => toast({ variant: 'destructive', title: t('Could not load'), description: t('Please try again.') }));
  }, [t, toast]);

  const form = useForm<GenerateFormValues>({
    resolver: zodResolver(makeGenerateFormSchema(t)),
    defaultValues: {
      topic: TOPIC_BUCKETS[0],
      language: 'en',
    },
  });

  async function handleGeneratePost(data: GenerateFormValues) {
    setIsGenerating(true);
    toast({ title: t("Generating Article..."), description: t("The AI is crafting a new blog post. This may take a moment.") });
    try {
        const result = await runAiFeature<GenerateBlogPostOutput>('BLOG_POST', data);
        // Saved as a draft straight away; publish it from the list when it reads well.
        const saved = await apiRequest<ServerPost>('/admin/blog', {
            method: 'POST',
            body: {
                title: result.title,
                language: data.language,
                metaTitle: result.meta_title.slice(0, 120),
                metaDescription: result.meta_description.slice(0, 200),
                keywords: (result.primary_keyword ? [result.primary_keyword, ...result.secondary_keywords] : result.secondary_keywords).slice(0, 20),
                excerpt: result.excerpt.slice(0, 1000),
                contentMarkdown: result.content_markdown,
                status: 'draft',
            },
        });
        setBlogPosts(prev => [fromServer(saved), ...prev]);
        toast({ title: t("Article Generated!"), description: t('Draft for "{title}" has been created.', { title: result.title }) });
        setIsGenerateDialogOpen(false);
        form.reset();
    } catch(err) {
        console.error(err);
        toast({ title: t("Generation Failed"), description: t("The AI failed to generate an article. Please try again."), variant: 'destructive' });
    } finally {
        setIsGenerating(false);
    }
  }

  async function handleStatusChange(postId: string, newStatus: 'published' | 'draft') {
    try {
        const updated = await apiRequest<ServerPost>(`/admin/blog/${postId}`, { method: 'PATCH', body: { status: newStatus } });
        setBlogPosts(posts => posts.map(p => (p.id === postId ? fromServer(updated) : p)));
        toast({ title: t("Post Status Updated"), description: newStatus === 'published' ? t("The post has been published.") : t("The post has been moved back to draft.") });
    } catch (e) {
        toast({ variant: 'destructive', title: t('Not saved'), description: e instanceof Error ? t(e.message) : t('Please try again.') });
    }
  }

  async function handleDeletePost(postId: string) {
    try {
        await apiRequest(`/admin/blog/${postId}`, { method: 'DELETE' });
        setBlogPosts(posts => posts.filter(p => p.id !== postId));
        toast({ variant: 'destructive', title: t('Post Deleted'), description: t('The blog post has been permanently removed.') });
    } catch (e) {
        toast({ variant: 'destructive', title: t('Not saved'), description: e instanceof Error ? t(e.message) : t('Please try again.') });
    }
  }


  return (
    <Card>
      <CardHeader className="flex flex-row items-center">
        <div className="grid gap-2">
          <CardTitle>{t('AI Content Engine')}</CardTitle>
          <CardDescription>
            {t('Generate, manage, and publish SEO-optimized blog content.')}
          </CardDescription>
        </div>
        <Dialog open={isGenerateDialogOpen} onOpenChange={setIsGenerateDialogOpen}>
          <DialogTrigger asChild>
            <Button size="sm" className="ml-auto gap-1">
              <PlusCircle className="h-4 w-4" />
              {t('Generate New Post')}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('Generate New SEO Article')}</DialogTitle>
              <DialogDescription>
                {t('Select a topic and language, and let the AI do the writing.')}
              </DialogDescription>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(handleGeneratePost)} className="space-y-4">
                 <FormField
                  control={form.control}
                  name="topic"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('Topic')}</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                        <SelectContent>
                          {TOPIC_BUCKETS.map((topic) => (
                            <SelectItem key={topic} value={topic}>{t(topic)}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="language"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('Language')}</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                        <SelectContent>
                           <SelectItem value="en">{t('English')}</SelectItem>
                           <SelectItem value="fr">{t('French')}</SelectItem>
                           <SelectItem value="es">{t('Spanish')}</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <DialogFooter>
                  <Button type="button" variant="ghost" onClick={() => setIsGenerateDialogOpen(false)}>{t('Cancel')}</Button>
                  <Button type="submit" disabled={isGenerating}>
                    {isGenerating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {t('Generate')}
                    </Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('Title')}</TableHead>
              <TableHead>{t('Language')}</TableHead>
              <TableHead>{t('Status')}</TableHead>
              <TableHead>{t('Created At')}</TableHead>
              <TableHead>
                <span className="sr-only">{t('Actions')}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {blogPosts.map((post) => (
              <TableRow key={post.id}>
                <TableCell className="font-medium">{post.title}</TableCell>
                <TableCell><Badge variant="outline">{post.language.toUpperCase()}</Badge></TableCell>
                <TableCell>
                   <Badge variant={post.status === 'published' ? 'default' : 'secondary'} className="capitalize">{post.status === 'published' ? t('Published') : t('Draft')}</Badge>
                </TableCell>
                 <TableCell className="text-xs text-muted-foreground">{new Date(post.createdAt).toLocaleDateString(locale)}</TableCell>
                <TableCell>
                  <Dialog>
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                        <Button aria-haspopup="true" size="icon" variant="ghost">
                            <MoreHorizontal className="h-4 w-4" />
                            <span className="sr-only">{t('Toggle menu')}</span>
                        </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                        <DropdownMenuLabel>{t('Actions')}</DropdownMenuLabel>
                        <DialogTrigger asChild>
                          <DropdownMenuItem><Eye className="mr-2 h-4 w-4" />{t('Preview')}</DropdownMenuItem>
                        </DialogTrigger>
                        <DropdownMenuItem><Edit className="mr-2 h-4 w-4" />{t('Edit')}</DropdownMenuItem>
                        {post.status === 'draft' ? (
                            <DropdownMenuItem onClick={() => handleStatusChange(post.id, 'published')}>
                                <Send className="mr-2 h-4 w-4" />{t('Publish')}
                            </DropdownMenuItem>
                        ) : (
                             <DropdownMenuItem onClick={() => handleStatusChange(post.id, 'draft')}>
                                <CloudOff className="mr-2 h-4 w-4" />{t('Unpublish')}
                            </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        <AlertDialog>
                            <AlertDialogTrigger asChild>
                                <DropdownMenuItem onSelect={(e) => e.preventDefault()} className="text-destructive">
                                    <Trash2 className="mr-2 h-4 w-4" />{t('Delete')}
                                </DropdownMenuItem>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                                <AlertDialogHeader>
                                <AlertDialogTitle>{t('Are you absolutely sure?')}</AlertDialogTitle>
                                <AlertDialogDescription>
                                    {t('This will permanently delete the post "{title}". This action cannot be undone.', { title: post.title })}
                                </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                <AlertDialogCancel>{t('Cancel')}</AlertDialogCancel>
                                <AlertDialogAction onClick={() => handleDeletePost(post.id)} className="bg-destructive hover:bg-destructive/90">
                                    {t('Delete')}
                                </AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>

                        </DropdownMenuContent>
                    </DropdownMenu>
                     <DialogContent className="max-w-3xl">
                        <DialogHeader>
                            <DialogTitle>{post.title}</DialogTitle>
                            <DialogDescription>{post.excerpt}</DialogDescription>
                        </DialogHeader>
                         <div className="prose prose-sm dark:prose-invert max-h-[60vh] overflow-y-auto p-1 mt-4">
                           <ReactMarkdown>{post.content_markdown}</ReactMarkdown>
                         </div>
                    </DialogContent>
                  </Dialog>
                </TableCell>
              </TableRow>
            ))}
            {blogPosts.length === 0 && (
                 <TableRow>
                    <TableCell colSpan={5} className="h-24 text-center">
                        {t('No blog posts have been generated yet.')}
                    </TableCell>
                </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
