import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "MK Jewels — Customer Experience · Management",
  robots: { index: false, follow: false, nocache: true },
};

export default function ManageLayout({ children }: { children: React.ReactNode }) {
  return <div lang="en">{children}</div>;
}
