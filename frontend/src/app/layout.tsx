import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";

export const metadata: Metadata = {
  title: "EvalEarth — HackerEarth Assessments, FaceCode & Proof-First Hiring",
  description:
    "Enterprise OA Engine, AI-Native Builder Sandboxes, FaceCode Live Technical Interviews, and Zero-Ghosting Proof-First Hiring.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="font-sans antialiased bg-he-canvas text-he-text-primary min-h-screen">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
