import {
  Badge,
  Box,
  Button,
  Callout,
  Flex,
  Heading,
  Link as ThemeLink,
  Table,
  Text,
} from "@radix-ui/themes";
import { Link, getRouteApi } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { OpenOrderRef } from "@/db/orders";
import { formatCombinedList, type CombinedMaterial } from "@/domain/orders/summary";
import { copyPlainText } from "@/pages/orders/copyText";
import { orderStatusColor, orderStatusLabels, orderTitle } from "@/pages/orders/format";

const routeApi = getRouteApi("/orders/summary");

export function OrdersSummaryPage() {
  const { summary } = routeApi.useLoaderData();
  const short = summary.materials.some((material) => material.shortfall > 0);

  return (
    <Flex direction="column" gap="5">
      <Text className="print-only" size="2" weight="bold">
        Kitchen RO
      </Text>
      <Flex className="no-print" gap="3" wrap="wrap">
        <ThemeLink asChild>
          <Link to="/orders">Back to orders</Link>
        </ThemeLink>
        <ThemeLink asChild>
          <Link to="/inventory">Inventory</Link>
        </ThemeLink>
      </Flex>
      <Flex direction="column" gap="2">
        <Heading as="h1" size="6">
          Combined list
        </Heading>
        <Text as="p" color="gray">
          This list adds every ingredient and kit still needed by draft and confirmed orders. Drafts
          have not taken stock yet. Confirmed orders already took their lots, so reserved is the
          quantity those open orders still hold. Short is what is missing after remaining stock and
          that reserved stock.
        </Text>
      </Flex>
      {summary.orders.length === 0 ? (
        <Text color="gray">No open orders. Drafts and confirmed orders show up here.</Text>
      ) : (
        <>
          <OpenOrdersTable orders={summary.orders} />
          {summary.materials.length === 0 ? (
            <Text color="gray">Open orders have nothing to gather yet.</Text>
          ) : (
            <CombinedMaterialsTable materials={summary.materials} />
          )}
        </>
      )}
      {short ? (
        <Callout.Root color="orange" variant="surface">
          <Flex direction="column" gap="1">
            <Text size="2">
              Some items are still short after remaining stock and reserved stock.
            </Text>
            <ThemeLink asChild>
              <Link to="/inventory">Edit inventory</Link>
            </ThemeLink>
          </Flex>
        </Callout.Root>
      ) : null}
      <CombinedListDocuments orders={summary.orders} materials={summary.materials} />
    </Flex>
  );
}

function OpenOrdersTable({ orders }: { orders: readonly OpenOrderRef[] }) {
  return (
    <Box style={{ overflowX: "auto" }}>
      <Table.Root variant="surface">
        <Table.Header>
          <Table.Row>
            <Table.ColumnHeaderCell>Customer</Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell>Status</Table.ColumnHeaderCell>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {orders.map((order) => (
            <Table.Row key={order.id}>
              <Table.Cell>
                <ThemeLink asChild>
                  <Link params={{ orderId: String(order.id) }} to="/orders/$orderId">
                    {orderTitle(order.customerName)}
                  </Link>
                </ThemeLink>
              </Table.Cell>
              <Table.Cell>
                <Badge color={orderStatusColor(order.status)} variant="soft">
                  {orderStatusLabels[order.status]}
                </Badge>
              </Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table.Root>
    </Box>
  );
}

function CombinedMaterialsTable({ materials }: { materials: readonly CombinedMaterial[] }) {
  return (
    <Box style={{ overflowX: "auto" }}>
      <Table.Root variant="surface">
        <Table.Header>
          <Table.Row>
            <Table.ColumnHeaderCell justify="end">Need</Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell justify="end">On hand</Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell justify="end">Reserved</Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell justify="end">Short</Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell>Item</Table.ColumnHeaderCell>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {materials.map((material) => (
            <Table.Row
              key={`${material.kind}-${material.ingredientId ?? material.kitId ?? material.name}`}
            >
              <Table.Cell justify="end">{material.quantity}</Table.Cell>
              <Table.Cell justify="end">{material.onHand}</Table.Cell>
              <Table.Cell justify="end">{material.reserved}</Table.Cell>
              <Table.Cell justify="end">
                <Text color={material.shortfall ? "red" : "gray"}>{material.shortfall}</Text>
              </Table.Cell>
              <Table.Cell>
                {material.name}
                {material.kind === "kit" ? (
                  <Text color="gray" size="1">
                    {" "}
                    · total attempts
                  </Text>
                ) : null}
              </Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table.Root>
    </Box>
  );
}

function CombinedListDocuments({
  orders,
  materials,
}: {
  orders: readonly OpenOrderRef[];
  materials: readonly CombinedMaterial[];
}) {
  const [fallback, setFallback] = useState<string | null>(null);
  const text = formatCombinedList({
    orders: orders.map((order) => ({
      title: orderTitle(order.customerName),
      statusLabel: orderStatusLabels[order.status],
    })),
    materials,
  });

  useEffect(() => {
    if (!fallback) {
      return;
    }
    const node = window.document.querySelector<HTMLTextAreaElement>("[data-combined-copy]");
    node?.focus();
    node?.select();
  }, [fallback]);

  async function copy() {
    try {
      await copyPlainText(text);
      setFallback(null);
      toast.success("Copied the combined list.");
    } catch (caught) {
      setFallback(text);
      toast.error(
        caught instanceof Error
          ? `${caught.message} The text is selected below.`
          : "Could not copy that text. It is selected below.",
      );
    }
  }

  return (
    <Flex className="no-print" direction="column" gap="2">
      <Flex gap="3" wrap="wrap">
        <Button
          type="button"
          variant="soft"
          onClick={() => {
            void copy();
          }}
        >
          Copy combined list
        </Button>
        <Button
          type="button"
          variant="soft"
          onClick={() => {
            window.print();
          }}
        >
          Print
        </Button>
      </Flex>
      {fallback ? (
        <textarea
          readOnly
          data-combined-copy=""
          aria-label="Text to copy"
          value={fallback}
          rows={Math.min(16, fallback.split("\n").length + 1)}
          style={{ width: "100%", fontFamily: "inherit" }}
        />
      ) : null}
    </Flex>
  );
}
