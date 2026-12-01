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
    icon: '/favicon.ico',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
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
