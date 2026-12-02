import type { Metadata } from "next";
import { SquishApp } from "@/components/SquishApp";

export const metadata: Metadata = {
  title: "Squishy Type",
  description: "Letters made of jelly, rubber, taffy or clay. Stretch them, then export the loop.",
};

export default function Page() {
  return <SquishApp />;
}
