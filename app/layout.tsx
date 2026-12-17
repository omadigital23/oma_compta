import "./globals.css";
export const metadata = {
  title: "OMA Compta | Sénégal",
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
