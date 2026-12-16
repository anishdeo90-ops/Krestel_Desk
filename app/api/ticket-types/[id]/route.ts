import { lookupRoutes } from "@/lib/lookup-routes";

// PATCH|DELETE /api/ticket-types/:id
export const { PATCH, DELETE } = lookupRoutes("ticket_types", "ticket_type", "Ticket type");
