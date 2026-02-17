import dynamic from "next/dynamic";

const DiffContent = dynamic(() => import("@/components/pages/diff-content"), {
  ssr: false,
  loading: () => <div className="min-h-screen" />,
});

export default function DiffPage() {
  return <DiffContent />;
}
