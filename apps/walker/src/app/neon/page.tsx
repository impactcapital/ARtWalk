import type { Metadata } from "next";
import "@fontsource/monoton/400.css";
import "@fontsource/josefin-sans/400.css";
import "@fontsource/josefin-sans/600.css";
import NeonTide from "./NeonTide";

export const metadata: Metadata = {
  title: "Neon Tide: Miami 2084",
  description: "A choose-your-adventure ride through a flooded, glowing future Miami, with real places to visit at the end.",
};

export default function NeonPage() {
  return <NeonTide />;
}
