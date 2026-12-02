
'use client';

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
import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import { localeOf } from '@3jn/shared/i18n';

const formatCurrency = (amount: number, currency = 'USD', locale = 'en-GB') => {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: currency,
    }).format(amount);
};

const commissionRate = 0.05; // 5%

const commissionData: any[] = [];


export default function CommissionsPage() {
  const { t, lang } = useI18n();
  const locale = localeOf(lang);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('Commission Revenue')}</CardTitle>
        <CardDescription>
          {t('An overview of commissions earned from successfully funded campaigns.')}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('Campaign')}</TableHead>
              <TableHead className="text-right">{t('Total Raised')}</TableHead>
              <TableHead className="text-right">{t('Commission ({n}%)', { n: (commissionRate * 100).toFixed(0) })}</TableHead>
              <TableHead className="text-center">{t('Status')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {commissionData.length > 0 ? commissionData.map((commission) => (
              <TableRow key={commission.id}>
                <TableCell>
                  <Link href={`/projects/${commission.slug}`} className="font-medium hover:underline">
                    {commission.title}
                  </Link>
                </TableCell>
                <TableCell className="text-right">
                  {formatCurrency(commission.totalRaised, commission.currency, locale)}
                </TableCell>
                 <TableCell className="text-right text-green-600">
                  {formatCurrency(commission.commissionEarned, commission.currency, locale)}
                </TableCell>
                <TableCell className="text-center">
                  <Badge>{commission.status}</Badge>
                </TableCell>
              </TableRow>
            )) : (
              <TableRow>
                <TableCell colSpan={4} className="h-24 text-center">
                  {t('No commission data available.')}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
