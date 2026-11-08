import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { loadOrder } from "@/lib/admin/loadOrder";
import { loadOrderInvitation } from "@/lib/admin/loadInvitation";
import { currentStaff } from "@/lib/supabase/server";
import { DetallePedido } from "./DetallePedido";

// This screen is always live per-request: an order changes as she works it,
// and a stale cached copy is worse than a fresh fetch.
export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const order = await loadOrder(id);
  return { title: order ? `Pedido #${order.number}` : "Pedido" };
}

export default async function PedidoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [order, staff, invitation] = await Promise.all([
    loadOrder(id),
    currentStaff(),
    loadOrderInvitation(id),
  ]);

  if (!order) notFound();

  const isTechAdmin = staff?.isTechAdmin ?? false;
  // The comprobante is open to every staff member (delete stays tech-admin only).
  const isStaff = staff != null;
  return (
    <DetallePedido
      order={order}
      canDelete={isTechAdmin}
      canIssueComprobante={isStaff}
      invitation={invitation}
    />
  );
}
