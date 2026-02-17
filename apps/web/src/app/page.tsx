import type { Metadata } from "next";
import dynamic from "next/dynamic";

const HomeContent = dynamic(() => import("@/components/pages/home-content"), {
  ssr: false,
  loading: () => <div className="min-h-screen" />,
});

export const metadata: Metadata = {
  title: "Diffit - Smart Text Comparison Tool",
  description:
    "Compare text, files, and documents with advanced diff visualization.",
};

export default function Page() {
  return <HomeContent />;
}
