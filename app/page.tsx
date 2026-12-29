"use client";

import dynamic from "next/dynamic";
import styles from "@/styles/page.module.scss";

// Client-only: the first render reads the saved workspace from localStorage.
const MultiStreamViewer = dynamic(
  () =>
    import("@/components/multi-stream-viewer").then(
      (module) => module.MultiStreamViewer,
    ),
  {
    ssr: false,
    loading: () => <p className={styles.loading}>Loading your streams</p>,
  },
);

export default function Home() {
  return <MultiStreamViewer />;
}
