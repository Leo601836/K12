import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "智胜高中 AI 平台测试版",
  description:
    "面向普通高考、强基计划与学科竞赛的高中学习资源平台和自营学习产品。",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
