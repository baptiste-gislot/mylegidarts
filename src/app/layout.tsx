import { SerwistProvider } from '@serwist/turbopack/react'
import type { Metadata, Viewport } from 'next'
import { Archivo, Big_Shoulders, Jersey_10, Noto_Color_Emoji } from 'next/font/google'
import { AppShell } from '@/components/AppShell'
import './globals.css'

// Lettrage de stade pour les titres et les scores, grotesque sobre pour le reste.
const display = Big_Shoulders({
  subsets: ['latin'],
  axes: ['opsz'],
  variable: '--font-display',
})

const body = Archivo({
  subsets: ['latin'],
  variable: '--font-body',
})

// Le kiosque (Ubuntu Server) n'a aucune police emoji : sans celle-ci, Chromium
// affiche des carrés. Découpée en tranches unicode-range, seules les tranches
// réellement utilisées sont téléchargées.
const emoji = Noto_Color_Emoji({
  weight: '400',
  subsets: ['emoji'],
  variable: '--font-emoji',
  preload: false,
  adjustFontFallback: false,
})

// Le lettrage du mode 8 bits (voir Secrets) : téléchargé seulement s'il s'affiche.
const retro = Jersey_10({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-retro',
  preload: false,
})

export const metadata: Metadata = {
  applicationName: 'MyLegiDarts',
  title: {
    default: 'MyLegiDarts',
    template: '%s · MyLegiDarts',
  },
  description:
    'Leaderboard de fléchettes : 4 volées de 3 fléchettes, le meilleur score fait la loi.',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'MyLegiDarts',
  },
  formatDetection: {
    telephone: false,
  },
}

export const viewport: Viewport = {
  themeColor: '#0B1230',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="fr"
      className={`${display.variable} ${body.variable} ${emoji.variable} ${retro.variable}`}
    >
      <body>
        <SerwistProvider swUrl="/serwist/sw.js" disable={process.env.NODE_ENV === 'development'}>
          <AppShell>{children}</AppShell>
        </SerwistProvider>
      </body>
    </html>
  )
}
