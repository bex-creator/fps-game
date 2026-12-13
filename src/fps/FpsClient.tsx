"use client";

import dynamic from "next/dynamic";

const App = dynamic(() => import("./App"), { ssr: false, loading: () => <div className="h-full w-full bg-[#0b0c0a]" /> });

export default function FpsClient() {
  return <App />;
}
