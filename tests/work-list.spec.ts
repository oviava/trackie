import { expect, test } from "@playwright/test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { changeStatusTool, workList, workListUri } from "../src/mcp-app/contract.ts";
import { receiptSchema } from "../src/model.ts";

declare global {
  interface Window {
    trackieTestCall: (params: unknown) => Promise<unknown>;
    trackieTestOpen: (url: string) => Promise<void>;
  }
}

test("inline work list uses the MCP bridge and shares changes and undo with the browser", async ({
  page,
  context,
}) => {
  const client = new Client({ name: "trackie-app-smoke", version: "1.0.0" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ["scripts/mcp.ts"],
      env: { TRACKIE_DB: process.env.TRACKIE_TEST_DB! },
    }),
  );

  try {
    const { tools } = await client.listTools();
    expect(tools.find((tool) => tool.name === "trackie_show_work")?._meta?.ui).toMatchObject({
      resourceUri: workListUri,
    });
    expect(tools.find((tool) => tool.name === changeStatusTool)?._meta?.ui).toEqual({
      visibility: ["app"],
    });
    for (const tool of tools.filter(({ name }) => name !== "trackie_show_work")) {
      expect(tool._meta?.ui ?? {}).not.toHaveProperty("resourceUri");
    }

    const { contents } = await client.readResource({ uri: workListUri });
    expect(contents).toHaveLength(1);
    const resource = contents[0];
    expect(resource).toMatchObject({ uri: workListUri, mimeType: RESOURCE_MIME_TYPE });
    if (!("text" in resource)) throw new Error("Expected an HTML resource.");
    expect(resource.text).toContain("<!doctype html>");
    expect(resource.text).not.toMatch(/<script[^>]+src=|<link\b/i);

    const source = "codex://threads/trackie-app-smoke";
    const title = "Inline status smoke";
    const nextAction = "Check the review notes";
    const saved = await client.callTool({
      name: "trackie_add",
      arguments: { title, status: "Review", nextAction, thread: source },
    });
    const { item } = receiptSchema.parse(saved.structuredContent);

    const arguments_ = { view: "attention", query: title };
    const show = await client.callTool({
      name: "trackie_show_work",
      arguments: arguments_,
    });
    expect(show.content).toEqual([
      { type: "text", text: `Review · ${title} · ${nextAction} · ${item.id} · ${source}` },
    ]);
    expect(workList.parse(show.structuredContent)).toMatchObject({
      view: "attention",
      items: [{ id: item.id, title, status: "Review" }],
    });

    const host = await context.newPage();
    const unexpectedRequests: Array<string> = [];
    await host.route("**/*", async (route) => {
      if (route.request().url() === "https://trackie-app.test/") {
        await route.fulfill({
          contentType: "text/html",
          body: "<title>MCP Apps test host</title>",
        });
      } else {
        unexpectedRequests.push(route.request().url());
        await route.abort();
      }
    });
    const toolCalls: Array<string> = [];
    await host.exposeFunction(
      "trackieTestCall",
      async (params: Parameters<Client["callTool"]>[0]) => {
        if (params.name !== changeStatusTool) throw new Error("Unexpected iframe tool.");
        toolCalls.push(params.name);
        return client.callTool(params);
      },
    );
    const opened: Array<string> = [];
    await host.exposeFunction("trackieTestOpen", (url: string) => {
      opened.push(url);
    });
    await host.goto("https://trackie-app.test/");
    await host.evaluate(
      ({ html, args, result }) => {
        const csp =
          "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'\">";
        const frame = document.createElement("iframe");
        frame.title = "Trackie";
        frame.sandbox.add("allow-scripts");
        frame.style.width = "680px";
        frame.style.height = "340px";
        window.addEventListener("message", async (event) => {
          if (event.source !== frame.contentWindow) return;
          const { method, id, params } = event.data;
          const send = (message: object) =>
            frame.contentWindow?.postMessage({ jsonrpc: "2.0", ...message }, "*");
          switch (method) {
            case "ui/initialize":
              send({
                id,
                result: {
                  protocolVersion: params.protocolVersion,
                  hostInfo: { name: "Trackie test host", version: "1.0.0" },
                  hostCapabilities: { serverTools: {}, openLinks: {} },
                  hostContext: { displayMode: "inline", theme: "dark" },
                },
              });
              break;
            case "ui/notifications/initialized":
              send({ method: "ui/notifications/tool-input", params: { arguments: args } });
              send({ method: "ui/notifications/tool-result", params: result });
              break;
            case "tools/call":
              send({ id, result: await window.trackieTestCall(params) });
              break;
            case "ui/open-link":
              await window.trackieTestOpen(params.url);
              send({ id, result: {} });
              break;
          }
        });
        frame.srcdoc = html.replace("<head>", "<head>" + csp);
        document.body.append(frame);
      },
      { html: resource.text, args: arguments_, result: show },
    );

    const view = host.frameLocator("iframe");
    const appRow = view.getByRole("article").filter({ hasText: title });
    await expect(view.getByRole("heading", { name: "My work" })).toBeVisible();
    await expect(view.getByText("Needs input & review")).toBeVisible();
    await expect(appRow.getByText(nextAction)).toBeVisible();
    await expect(appRow.getByText("Review", { exact: true })).toBeVisible();
    await expect(appRow.locator(".w-field svg")).toHaveCount(1);
    await appRow.getByRole("button", { name: title }).click();
    await appRow.getByRole("button", { name: `Open thread 1 for ${title}` }).click();
    await expect.poll(() => opened).toEqual([source]);

    await page.goto("/");
    const browserRow = page.getByRole("article").filter({ hasText: title });
    await expect(browserRow.getByText("Review", { exact: true })).toBeVisible();

    await host.bringToFront();
    await appRow.getByRole("combobox", { name: `New status for ${title}` }).selectOption("Waiting");
    await appRow.getByRole("button", { name: `Apply status for ${title}` }).press("Enter");
    await expect(view.getByText("No matching work.")).toBeVisible();
    await expect(browserRow.getByText("Waiting", { exact: true })).toBeVisible();
    const undo = view.getByRole("button", { name: `Undo status change for ${title}` });
    await expect(undo).toBeFocused();
    await undo.press("Enter");
    await expect(appRow.getByText("Review", { exact: true })).toBeVisible();
    await expect(browserRow.getByText("Review", { exact: true })).toBeVisible();

    await appRow.getByRole("combobox").selectOption("Needs input");
    await appRow.getByRole("button", { name: `Apply status for ${title}` }).click();
    await expect(appRow.getByText("Needs input", { exact: true })).toBeVisible();
    await client.callTool({ name: "trackie_update", arguments: { id: item.id, status: "Saved" } });
    await undo.click();
    await expect(view.getByRole("alert")).toHaveText(
      "Work item changed since this list loaded. Open My work again.",
    );
    await expect(browserRow.getByText("Saved", { exact: true })).toBeVisible();
    expect(toolCalls).toEqual(Array(4).fill(changeStatusTool));
    expect(unexpectedRequests).toEqual([]);
  } finally {
    await client.close();
  }
});
