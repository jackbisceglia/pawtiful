import { DisplayId } from "../../lib/display-id/service.js";

export const LocationId = DisplayId.SchemaBranded("LocationId");
export type LocationId = typeof LocationId.Type;
