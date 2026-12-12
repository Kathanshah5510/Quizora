import { ImageResponse } from "next/og";
import { SITE_NAME, SITE_TITLE } from "@/lib/site";

// Preview card shown when a link to the site is shared.
export const alt = SITE_TITLE;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #2f4fd8, #6d4fe0)",
          color: "#ffffff",
        }}
      >
        <div style={{ fontSize: 140, fontWeight: 700 }}>{SITE_NAME}</div>
        <div style={{ fontSize: 48, marginTop: 16 }}>Online Exam Platform with AI Grading</div>
      </div>
    ),
    size
  );
}
