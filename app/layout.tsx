import "./globals.css";
export const metadata = {
  title: "SOJIF Compta | Sénégal",
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
