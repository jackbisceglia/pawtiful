import { Equal, String } from "effect";

export const PRODUCTION_STAGE = "production";

export const isDevStage = String.startsWith("dev_");

export const isProductionStage = Equal.equals(PRODUCTION_STAGE);
