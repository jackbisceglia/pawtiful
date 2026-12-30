import type { LocationWithViewer } from "@pawtiful/core/modules/locations/contract/schema";
import type { UserId } from "@pawtiful/core/modules/users/contract/schema";
import { Option } from "effect";

type ViewerState = {
  readonly checkingSession: boolean;
  readonly userId: Option.Option<UserId>;
};

export const savedViewer = (location: LocationWithViewer, state: ViewerState) =>
  Option.filter(location.viewer, ({ userId }) => state.checkingSession || Option.contains(state.userId, userId));

export const savedStatus = (location: LocationWithViewer, state: ViewerState) =>
  Option.map(savedViewer(location, state), ({ saved }) => saved);
