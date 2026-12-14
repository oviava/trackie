import type { ReactNode } from "react";
import { Alert, AlertDescription } from "./ui/alert";

export function ErrorAlert({ children }: { children: ReactNode }) {
  return (
    <Alert className="w-alert" variant="destructive">
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}
