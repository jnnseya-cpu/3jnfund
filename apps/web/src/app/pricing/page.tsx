import { redirect } from 'next/navigation';

/** Pricing lives on the fees page. */
export default function PricingPage() {
  redirect('/fee-policy');
}
