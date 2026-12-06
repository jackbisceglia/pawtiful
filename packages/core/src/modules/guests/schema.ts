import { Id } from "../../lib/id/service.js";

export const GuestId = Id.SchemaBranded("GuestId");
export type GuestId = typeof GuestId.Type;
