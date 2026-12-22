import QRCode from "qrcode";
import { cleanSource } from "@/lib/apply/validate";
import { applyUrl } from "@/lib/apply/server";

export const dynamic = "force-dynamic";

/** Print-ready QR (1200 px). Add ?src=poster-wynwood to track where scans come from. */
export async function GET(req: Request) {
  const src = new URL(req.url).searchParams.get("src");
  const png = await QRCode.toBuffer(applyUrl(src), {
    errorCorrectionLevel: "H", margin: 4, width: 1200, color: { dark: "#080c18", light: "#ffffff" },
  });
  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": `inline; filename="artwalk-apply-${cleanSource(src) ?? "main"}.png"`,
    },
  });
}
