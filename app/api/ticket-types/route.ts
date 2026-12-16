import { lookupRoutes } from "@/lib/lookup-routes";

// POST /api/ticket-types {name}
export const { POST } = lookupRoutes("ticket_types", "ticket_type", "Ticket type");
