import type { Metadata } from "next";
import Planner from "./Planner";

export const metadata: Metadata = {
  title: "Ike Site Planner · ARtWalk Miami",
  robots: { index: false, follow: false },
};

export default function PlanPage() {
  return <Planner />;
}
