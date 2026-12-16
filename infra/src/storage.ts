import * as Cloudflare from "@alchemy.run/cloudflare";
import { Stage } from "alchemy";
import { retain } from "alchemy/RemovalPolicy";
import { Effect } from "effect";

import { isProductionStage } from "./stage.js";

export const MediaBucket = Cloudflare.R2.Bucket("PawtifulMediaBucket").pipe(
  retain(Effect.map(Stage, isProductionStage)),
);
