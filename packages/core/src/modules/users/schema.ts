import { Id } from "../../lib/id/service.js";

export const UserId = Id.SchemaBranded("UserId");
export type UserId = typeof UserId.Type;
