// The single schema entrypoint for `drizzle-kit` (see the root
// `drizzle.config.ts`) and `./relations.ts`: every module's `*Table`.
export {
  authAccountsTable,
  authSessionsTable,
  authVerificationsTable,
} from "../../../modules/auth/contract/sql.js";
export { eventsTable } from "../../../modules/events/contract/sql.js";
export { guestsTable } from "../../../modules/guests/contract/sql.js";
export { locationsTable } from "../../../modules/locations/contract/sql.js";
export { usersTable } from "../../../modules/users/contract/sql.js";
export {
  visitGuestsTable,
  visitsTable,
} from "../../../modules/visits/contract/sql.js";
