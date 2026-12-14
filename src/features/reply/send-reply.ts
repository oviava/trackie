import type { z } from "zod";
import type { replyInput } from "@/model";

const unconfirmed = "Delivery is unconfirmed. Check the Codex thread before trying again.";

export async function sendReply(input: z.input<typeof replyInput>) {
  const response = await fetch("/api/items", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Trackie-Action": "explicit-reply" },
    body: JSON.stringify(input),
  }).catch(() => {
    throw new Error(unconfirmed);
  });
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(data?.error || "Could not send this reply. Check the linked thread.");
  switch (data?.result) {
    case "queued":
      return "Reply queued in Codex.";
    case "warning":
      return "Reply queued. Open the thread to check whether Codex resumed.";
    case "unavailable":
      throw new Error("Codex CLI is unavailable. Open the thread to reply directly.");
    default:
      throw new Error(unconfirmed);
  }
}
