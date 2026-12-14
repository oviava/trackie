import { App, type AppEventMap } from "@modelcontextprotocol/ext-apps";
import { statuses, type Status } from "@/model";
import { changeStatusTool, statusReceipt, workList, type WorkRow } from "./contract";

export type WorkList = ReturnType<typeof workList.parse>;
export type StatusChange = { item: WorkRow; status: Status; restoring?: boolean };
const bridgeOptions = { timeout: 10_000 };

export function connectBridge(
  onList: (data: WorkList) => void,
  onError: (message: string) => void,
) {
  const app = new App({ name: "Trackie work list", version: "1.0.0" });
  const timer = window.setTimeout(
    () => onError("Trackie work did not load. Open My work again."),
    15_000,
  );

  function onToolResult(result: AppEventMap["toolresult"]) {
    window.clearTimeout(timer);
    const data = workList.safeParse(result.structuredContent);
    if (result.isError || !data.success) {
      onError("Trackie could not load this list.");
      return;
    }
    onList(data.data);
  }
  function onToolCancelled() {
    window.clearTimeout(timer);
    onError("Loading Trackie work was cancelled.");
  }
  function onHostContextChanged({ theme }: AppEventMap["hostcontextchanged"]) {
    if (theme) document.documentElement.dataset.theme = theme;
  }

  app.addEventListener("toolresult", onToolResult);
  app.addEventListener("toolcancelled", onToolCancelled);
  app.addEventListener("hostcontextchanged", onHostContextChanged);
  let closed = false;
  void app
    .connect(undefined, bridgeOptions)
    .then(() => {
      const theme = app.getHostContext()?.theme;
      if (!closed && theme) document.documentElement.dataset.theme = theme;
    })
    .catch(() => {
      window.clearTimeout(timer);
      if (!closed) onError("Could not connect to Trackie. Open My work again.");
    });
  return {
    close() {
      closed = true;
      window.clearTimeout(timer);
      app.removeEventListener("toolresult", onToolResult);
      app.removeEventListener("toolcancelled", onToolCancelled);
      app.removeEventListener("hostcontextchanged", onHostContextChanged);
      void app.close();
    },
    async openLink(url: string) {
      try {
        await app.openLink({ url }, bridgeOptions);
      } catch {
        onError(
          "This host could not open the link. Open Trackie at http://127.0.0.1:4317/ to continue.",
        );
      }
    },
    async changeStatus({ item, status, restoring }: StatusChange) {
      const unconfirmed = "Trackie could not confirm the status change. Open My work again.";
      const result = await app
        .callServerTool(
          {
            name: changeStatusTool,
            arguments: { id: item.id, status, expectedUpdatedAt: item.updatedAt },
          },
          bridgeOptions,
        )
        .catch(() => {
          throw new Error(unconfirmed);
        });
      if (result.isError) {
        const message = result.content.find((entry) => entry.type === "text")?.text;
        throw new Error(
          message === "Work item changed since this list loaded. Open My work again."
            ? message
            : "Trackie could not change this status. Open My work again.",
        );
      }
      const receipt = statusReceipt.safeParse(result.structuredContent);
      if (!receipt.success || !receipt.data.changed || receipt.data.item.id !== item.id)
        throw new Error(unconfirmed);
      const updated = receipt.data.item;
      return {
        updated,
        undo: restoring ? null : { item: updated, status: item.status, restoring: true },
        notice: restoring
          ? `Undid change. ${updated.title} is ${status}.`
          : `${updated.title} moved to ${status}.`,
      };
    },
  };
}

export function replaceRow(current: WorkList, updated: WorkRow): WorkList {
  const items = current.items.map((row) => (row.id === updated.id ? updated : row));
  return {
    ...current,
    items: items.sort(
      (a, b) =>
        statuses.indexOf(a.status) - statuses.indexOf(b.status) ||
        b.updatedAt.localeCompare(a.updatedAt),
    ),
  };
}
