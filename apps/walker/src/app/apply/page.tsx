import type { Metadata } from "next";
import ApplyForm from "./ApplyForm";

export const metadata: Metadata = {
  title: "Call for artists · MiamiVerse ARtWalk",
  description: "Artists and galleries: register and submit your work to MiamiVerse ARtWalk.",
};

export default function ApplyPage() {
  return <ApplyForm />;
}
