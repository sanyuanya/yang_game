import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "叠层凑三消除（Web 原型）",
  description: "羊了个羊风格：叠层牌堆 + 槽位凑三消除 + 撤销（v0.1）",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="min-h-dvh overflow-x-hidden bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
