
"use client";

import { useEffect, useState } from "react";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { format } from "date-fns";
import { getNewsletterHistory } from "@/lib/api-frontend-services";
import { useToast } from "@/hooks/use-toast";
import { fr as frLocale } from "date-fns/locale";
import { useI18n } from "@/lib/i18n";

const AUDIENCE: Record<string, string> = { all_users: "All Users", investors: "Investors", project_owners: "Project Owners", filtered_users: "Filtered Users" };
const STATUS: Record<string, string> = { sent: "Sent", queued: "Queued", sending: "Sending", failed: "Failed", draft: "Draft" };

export default function NewsletterHistoryPage() {
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();
  const { t, lang } = useI18n();

  useEffect(() => {
    getNewsletterHistory()
      .then(setRecords)
      .catch(err => {
        toast({
          title: t("Error fetching history"),
          description: t(err.message),
          variant: "destructive"
        })
      })
      .finally(() => setLoading(false));
  }, [toast, t]);

  if (loading) return <div className="p-6 flex justify-center"><Loader2 className="animate-spin" /></div>;

  return (
    <div className="space-y-6">
       <div className="flex items-center gap-4">
            <Button variant="outline" size="icon" asChild>
                <Link href="/dashboard/admin/newsletter"><ArrowLeft/></Link>
            </Button>
            <h1 className="text-2xl font-semibold">{t("Newsletter History")}</h1>
        </div>

      <div className="grid gap-4">
        {records.length > 0 ? records.map((entry) => (
          <Card key={entry.id}>
            <CardHeader>
              <div className="flex justify-between items-start">
                 <div>
                    <CardTitle>{entry.subject}</CardTitle>
                    <CardDescription>
                        {t("Sent: {date} | Topic: {topic}", { date: entry.sentAt ? format(new Date(entry.sentAt._seconds * 1000), 'PPP p', lang === 'fr' ? { locale: frLocale } : undefined) : "—", topic: entry.topic })}
                    </CardDescription>
                 </div>
                  <Badge variant={entry.status === 'sent' ? 'default' : 'secondary'} className="capitalize">{STATUS[entry.status] ? t(STATUS[entry.status]) : entry.status}</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p><strong>{t("Audience:")}</strong> <span className="capitalize">{AUDIENCE[entry.audience] ? t(AUDIENCE[entry.audience]) : entry.audience.replace('_', ' ')}</span></p>
              <p><strong>{t("Recipients:")}</strong> {entry.recipientCount ?? t("N/A")}</p>
              <details>
                <summary className="cursor-pointer text-xs text-primary hover:underline">
                  {t("View HTML Preview")}
                </summary>
                <div
                  className="border rounded mt-2 p-2 bg-card max-h-64 overflow-auto"
                  dangerouslySetInnerHTML={{ __html: entry.html }}
                />
              </details>
            </CardContent>
          </Card>
        )) : (
            <Card>
                <CardContent className="p-12 text-center text-muted-foreground">
                    {t("No newsletter history found.")}
                </CardContent>
            </Card>
        )}
      </div>
    </div>
  );
}
