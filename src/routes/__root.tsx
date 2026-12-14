import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import type { ReactNode } from "react";
import sheet from "../styles.css?url";

export const Route = createRootRoute({
  headers: () => ({ "Content-Security-Policy": "frame-ancestors 'none'" }),
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Trackie" },
    ],
    links: [{ rel: "stylesheet", href: sheet }],
  }),
  component: Outlet,
  shellComponent: ({ children }: { children: ReactNode }) => (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  ),
});
