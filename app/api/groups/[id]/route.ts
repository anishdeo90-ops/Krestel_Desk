import { lookupRoutes } from "@/lib/lookup-routes";

// PATCH|DELETE /api/groups/:id
export const { PATCH, DELETE } = lookupRoutes("groups", "group", "Group");
