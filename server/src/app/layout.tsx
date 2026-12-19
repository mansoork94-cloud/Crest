import type {Metadata} from 'next';
import './globals.css';
import { Toaster } from "@/components/ui/toaster"
import { FirebaseClientProvider } from '@/firebase';
import { AuthProvider } from '@/firebase/auth/auth-provider';
import { ThemeProvider } from '@/components/theme-provider';
import DynamicFavicon from '@/components/layout/dynamic-favicon';
import NextTopLoader from 'nextjs-toploader';

export const metadata: Metadata = {
  title: 'Crest',
  description: 'Enterprise Project Management Solutions',
  manifest: '/manifest.json',
  icons: {
    icon: '/icon.svg',
    shortcut: '/icon.svg',
    apple: '/icon.svg',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // In split hosting the pages are served from crest.<domain> but the API lives on
  // crestapi.<domain>. Many components call fetch('/api/...') directly, which would
  // hit the page's own origin (no database). This inline script runs before any app
  // code and rewrites every same-origin /api/... request to the API host, adding the
  // session cookie. If NEXT_PUBLIC_API_URL is set it is used; otherwise a page on
  // crest.<domain> targets crestapi.<domain>. On a single host nothing is rewritten.
  const configuredApiBase = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/+$/, '');
  const apiRewriteScript =
    '(function(){try{' +
    'if(typeof window==="undefined")return;' +
    'var cfg=' + JSON.stringify(configuredApiBase) + ';' +
    'var base=cfg;' +
    'if(!base){var h=location.hostname;if(h.indexOf("crest.")===0){base=location.protocol+"//"+location.host.replace(/^crest\\./,"crestapi.");}}' +
    'if(!base)return;' +
    'var of=window.fetch.bind(window);' +
    'window.fetch=function(input,init){try{' +
    'if(typeof input==="string"){var nu=null;' +
    'if(input.indexOf("/api/")===0){nu=base+input;}' +
    'else if(input.indexOf(location.origin+"/api/")===0){nu=base+input.substring(location.origin.length);}' +
    'if(nu){return of(nu,Object.assign({credentials:"include"},init||{}));}}' +
    '}catch(e){}return of(input,init);};' +
    '}catch(e){}})();';
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                if (typeof window === 'undefined') return;
                const cleanNode = function(el) {
                  if (el && el.nodeType === 1) {
                    el.removeAttribute('bis_skin_checked');
                    el.removeAttribute('bis_size');
                    el.removeAttribute('bis_id');
                  }
                };
                document.querySelectorAll('[bis_skin_checked],[bis_size],[bis_id]').forEach(cleanNode);
                const observer = new MutationObserver(function(mutations) {
                  for (var i = 0; i < mutations.length; i++) {
                    cleanNode(mutations[i].target);
                  }
                });
                observer.observe(document.documentElement, {
                  attributes: true,
                  subtree: true,
                  attributeFilter: ['bis_skin_checked', 'bis_size', 'bis_id']
                });
                setTimeout(function() { observer.disconnect(); }, 2500);
              })();
            `,
          }}
        />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Lato:ital,wght@0,400;0,700;1,400;1,700&family=Montserrat:ital,wght@0,400;0,700&display=swap" rel="stylesheet" />
        <link rel="manifest" href="/manifest.json" />
        
        {/* PWA & Mobile Meta Tags */}
        <meta name="theme-color" content="#6AB475" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="Crest" />
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=0, viewport-fit=cover" />
        <script dangerouslySetInnerHTML={{ __html: apiRewriteScript }} />
      </head>
      <body className="font-body antialiased" suppressHydrationWarning>
        <NextTopLoader 
          color="hsl(var(--primary))"
          showSpinner={false}
          shadow="0 0 10px hsl(var(--primary)),0 0 5px hsl(var(--primary))"
        />
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem
          disableTransitionOnChange
        >
          <FirebaseClientProvider>
            <AuthProvider>
              <DynamicFavicon />
              {children}
              <Toaster />
            </AuthProvider>
          </FirebaseClientProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
