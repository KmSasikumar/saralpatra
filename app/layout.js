import "./globals.css";

export const metadata = {
  title: "SaralPatra — official documents, in your own language",
  description:
    "Photograph or paste any government letter, bank notice, bill or agreement. SaralPatra explains it in plain words in Telugu, Hindi, Tamil, Bengali and more — key facts, deadlines and next steps, grounded only in your document.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
