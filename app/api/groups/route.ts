import { lookupRoutes } from "@/lib/lookup-routes";

// POST /api/groups {name}
export const { POST } = lookupRoutes("groups", "group", "Group");
