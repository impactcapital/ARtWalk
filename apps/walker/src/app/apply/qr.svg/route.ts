import QRCode from "qrcode";
import { applyUrl } from "@/lib/apply/server";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const svg = await QRCode.toString(applyUrl(new URL(req.url).searchParams.get("src")), {
    type: "svg", errorCorrectionLevel: "H", margin: 4, color: { dark: "#080c18", light: "#ffffff" },
  });
  return new Response(svg, { headers: { "Content-Type": "image/svg+xml" } });
}
