
import type { Metadata, Viewport } from 'next';
import './globals.css';
import '@fontsource/cormorant-garamond/400.css';
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/cormorant-garamond/400-italic.css';
import '@fontsource-variable/inter';
import '@/components/landing/lux.css';
import { cn } from '@/lib/utils';
import { Providers } from '@/components/providers';
import Script from 'next/script';
import { siteUrl } from '@3jn/shared/site';
import { getLang } from '@/lib/i18n-server';
import { dirOf } from '@3jn/shared/i18n';
import { PwaRegister } from '@/components/pwa-register';

const META = {
  en: { title: '3JN Fund: Back it early. Own it for real.', description: 'Own real shares or a cut of the revenue in vetted, AI risk-rated businesses across Africa and beyond. Small tickets welcome, full refund if a raise falls short. Founders: turn your believers into backers.' },
  es: { title: '3JN Fund: Apuesta pronto. Sé dueño de verdad.', description: 'Compra acciones reales o una parte de los ingresos de empresas verificadas y calificadas por riesgo con IA en África y más allá. Inversiones pequeñas bienvenidas y reembolso total si una ronda no alcanza su meta. Fundadores: conviertan a quienes creen en ustedes en inversores.' },
  pt: { title: '3JN Fund: Aposte cedo. Seja dono de verdade.', description: 'Compre ações reais ou uma parte das receitas de empresas verificadas e avaliadas quanto ao risco por IA em África e não só. Pequenos investimentos bem-vindos e reembolso total se uma angariação não atingir a meta. Fundadores: transformem quem acredita em vocês em investidores.' },
  sw: { title: '3JN Fund: Wekeza mapema. Miliki kweli.', description: 'Nunua hisa halisi au sehemu ya mapato ya biashara zilizohakikiwa na kupimwa hatari na AI barani Afrika na kwingineko. Uwekezaji mdogo unakaribishwa, na unarejeshewa pesa zote uchangishaji usipofikia lengo. Waanzilishi: wageuzeni wanaowaamini kuwa wawekezaji.' },
  ar: { title: '3JN Fund: استثمر مبكرًا. وامتلك حقًا.', description: 'اشترِ أسهمًا حقيقية أو حصة من إيرادات شركات موثّقة ومقيّمة المخاطر بالذكاء الاصطناعي في أفريقيا وخارجها. الاستثمارات الصغيرة مرحّب بها، واسترداد كامل إذا لم تبلغ الحملة هدفها. أيها المؤسسون: حوّلوا من يؤمنون بكم إلى مستثمرين.' },
  fr: { title: '3JN Fund : Misez tôt. Possédez pour de vrai.', description: "Possédez de vraies actions ou une part du chiffre d'affaires d'entreprises vérifiées et notées par une IA d'analyse des risques, en Afrique et au-delà. Petits tickets bienvenus, remboursement intégral si une levée n'atteint pas son objectif. Fondateurs : transformez ceux qui croient en vous en investisseurs." },
} as const;

export async function generateMetadata(): Promise<Metadata> {
  return {
    // Makes share links and preview images absolute: https://3jncrowdfunding.com/...
    metadataBase: new URL(siteUrl()),
    ...META[await getLang()],
    applicationName: '3JN Fund',
    // Installed on an iPhone or iPad's home screen, it opens full screen like an app.
    appleWebApp: { capable: true, title: '3JN Fund', statusBarStyle: 'black-translucent' },
    formatDetection: { telephone: false },
  };
}

export const viewport: Viewport = {
  themeColor: '#080b17',
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

const PIXEL_ID = process.env.NEXT_PUBLIC_FACEBOOK_PIXEL_ID;
const GTM_ID = process.env.NEXT_PUBLIC_GTM_ID;

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const lang = await getLang();
  return (
    <html lang={lang} dir={dirOf(lang)} className="dark" suppressHydrationWarning>
      <head>
        {GTM_ID && (
          <Script id="gtm-head" strategy="afterInteractive">
            {`
              (function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
              new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
              j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
              'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
              })(window,document,'script','dataLayer','${GTM_ID}');
            `}
          </Script>
        )}
        {PIXEL_ID && (
           <Script id="fb-pixel-base" strategy="afterInteractive">
            {`
              !function(f,b,e,v,n,t,s)
              {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
              n.callMethod.apply(n,arguments):n.queue.push(arguments)};
              if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
              n.queue=[];t=b.createElement(e);t.async=!0;
              t.src=v;s=b.getElementsByTagName(e)[0];
              s.parentNode.insertBefore(t,s)}(window, document,'script',
              'https://connect.facebook.net/en_US/fbevents.js');
              fbq('init', '${PIXEL_ID}');
              fbq('track', 'PageView');
            `}
          </Script>
        )}
      </head>
      <body className={cn('font-body antialiased min-h-screen bg-background text-foreground flex flex-col')}>
        {GTM_ID && (
          <noscript>
            <iframe
              src={`https://www.googletagmanager.com/ns.html?id=${GTM_ID}`}
              height="0"
              width="0"
              style={{ display: 'none', visibility: 'hidden' }}
            ></iframe>
          </noscript>
        )}
         {PIXEL_ID && (
          <noscript>
            <img
              height="1"
              width="1"
              style={{ display: "none" }}
              src={`https://www.facebook.com/tr?id=${PIXEL_ID}&ev=PageView&noscript=1`}
            />
          </noscript>
        )}
        <Providers lang={lang}>{children}</Providers>
        <PwaRegister />
      </body>
    </html>
  );
}
