import { createFileRoute } from "@tanstack/react-router";
import { pageError } from "@/components/PageError";
import { pagePending } from "@/components/PagePending";
import { summarizeOpenOrders } from "@/db/orders";
import { openAppDatabase } from "@/db/open";
import { OrdersSummaryPage } from "@/pages/orders/OrdersSummaryPage";

export const Route = createFileRoute("/orders/summary")({
  loader: async () => {
    const database = await openAppDatabase();
    const summary = await summarizeOpenOrders(database.db);
    return { summary };
  },
  component: OrdersSummaryPage,
  pendingComponent: pagePending("Loading the combined list…"),
  errorComponent: pageError("Could not load the combined list."),
});
