import type { LocationWithViewer } from "@pawtiful/core/modules/locations/contract/schema";
import type { UserId } from "@pawtiful/core/modules/users/contract/schema";
import { Option } from "effect";

type ViewerState = {
  readonly checkingSession: boolean;
  readonly userId: Option.Option<UserId>;
};

export const savedStatus = (location: LocationWithViewer, state: ViewerState) =>
  location.viewer.pipe(
    Option.filter(({ userId }) => state.checkingSession || Option.contains(state.userId, userId)),
    Option.map(({ saved }) => saved),
  );
