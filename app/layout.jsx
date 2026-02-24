import './globals.css'


export const metadata = {
  title: 'Curator AI',
  description: 'A real-time AI image filtering gallery powered by Gemini',
}


export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}