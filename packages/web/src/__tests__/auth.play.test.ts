import { type Location, LocationId } from "@pawtiful/core/modules/locations/contract/schema";
import { Array, Deferred, Duration, Effect, Layer, Match, Option } from "effect";
import { TestClock } from "effect/testing";
import { Router } from "effect/ui";
import { TestHtmlHost } from "effect/ui/html/testing";
import { Locator, Play, TestHost } from "effect/ui/testing";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { App } from "../App.js";
import { ApiClientLayer } from "../lib/api/layer.js";
import { AuthUnavailable, EmailTaken, InvalidCredentials } from "../lib/auth/errors.js";
import { Auth } from "../lib/auth/service.js";
import { MockLocations } from "../lib/locations/preview.mock.js";
import { Routes } from "../routes/index.js";
import { eventAt, guestNamed, griggsPark, locationResponse, robinId, samId } from "./api.js";
import { AuthAction, type AuthAnswer, fakeAuth } from "./auth.js";

vi.mock("../lib/locations/preview.js", async () => {
  const { MockLocations } = await import("../lib/locations/preview.mock.js");
  return {
    toPreview: ({ id }: Location) => Option.getOrThrow(Array.findFirst(MockLocations, (location) => location.id === id)),
  };
});

const locations = Array.map(MockLocations, ({ id, name, address }) => ({
  ...griggsPark,
  id,
  title: name,
  address,
}));

beforeEach(() => {
  vi.stubEnv("VITE_API_URL_BASE", "https://api.example.com");
  vi.stubEnv("VITE_API_URL_PORT", undefined);
  vi.stubGlobal("fetch", (url: URL) => Promise.resolve(locationResponse(url, locations, locations)));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const email = "robin@example.com";
const signedOut: AuthAnswer = Effect.succeedNone;
const signedIn: AuthAnswer = Effect.succeedSome({ id: robinId, email, name: "Robin" });
const unavailable: AuthAnswer = Effect.fail(new AuthUnavailable({ cause: "offline" }));
const unavailableMessage = "We couldn’t reach Pawtiful. Please try again.";

type Screen = Exclude<Routes["_tag"], "Storybook" | "StorybookIndex" | "Flyer" | "NotFound">;
const griggs = { params: { id: LocationId.make("griggs-park1") } };
const href = (screen: Screen) => screen === "Location" ? Routes.Location.href(griggs) : Routes[screen].href();

const run = (
  screen: Screen,
  responses: AuthAnswer[],
  test: (
    page: Effect.Success<ReturnType<typeof mount>>,
    actions: AuthAction[],
    history: ReturnType<typeof Router.memoryHistory>,
  ) => Effect.Effect<void, unknown, Router.Router | TestHost.TestHost | TestHtmlHost.TestHtmlHost | TestClock.TestClock>,
) => {
  const history = Router.memoryHistory(href(screen));
  const actions: AuthAction[] = [];

  return Effect.gen(function* () {
    const page = yield* mount(screen);
    yield* test(page, actions, history);

    expect(actions).toHaveLength(responses.length);
  }).pipe(
    Effect.scoped,
    Effect.provide([
      TestHost.layer(),
      ApiClientLayer,
      TestHtmlHost.layer(),
      TestClock.layer(),
      Router.memory({ routes: Routes, history }),
      fakeAuth((action) => {
        const response = responses[actions.length];
        actions.push(action);

        return response ?? Effect.die("Unexpected auth request");
      }),
    ]),
    Effect.runPromise,
  );
};

const mount = (screen: Screen) => Play.make(App, { route: screen === "Location" ? Routes.Location(griggs) : Routes[screen]() });
const form = Locator.tag("form");

const returnToTab = Effect.gen(function* () {
  yield* TestHost.setVisible(false);
  yield* TestClock.adjust(Duration.minutes(2));
  yield* TestHost.setVisible(true);
});

const submit = Effect.fnUntraced(function* (
  page: Effect.Success<ReturnType<typeof mount>>,
  fields: Record<string, string> = { email, password: "test-password" },
) {
  for (const [name, value] of Object.entries(fields)) {
    yield* page.fire(Locator.attr("name", name), "input", { value });
  }

  yield* page.fire(form, "submit");
});

const dashboard = Locator.className("dashboard");
const schedule = Locator.className("slot-list");
const greeting = Locator.text("Hey, Robin");
const heading = Locator.attr("id", "auth-title");
const dialog = Locator.attr("role", "dialog");
const profile = Locator.attr("aria-label", "Robin, profile menu");
const close = Locator.attr("aria-label", "Close");
const menuItem = (value: string) => Locator.attr("data-menu-item", value);
const profileItem = menuItem("profile");
const signOutItem = menuItem("signOut");

it("opens deep links over the landing page and closes on a backdrop press", () =>
  run(
    "SignIn",
    [signedOut],
    Effect.fnUntraced(function* (page) {
      yield* page.expect(Locator.tag("main")).toHaveCount(1);
      yield* page.expect(Locator.attr("class", "landing")).toExist();
      yield* page.expect(dialog).toHaveAttribute("aria-modal", "true");
      yield* page.expect(dialog).toHaveAttribute("aria-labelledby", "auth-title");

      yield* page.click(Locator.attr("data-dialog-backdrop", "auth-dialog"));
      yield* page.expect(dialog).toHaveCount(0);
      yield* page.expect(Locator.attr("data-final-focus", "auth-dialog")).toHaveText("Sign in");
    }),
  ));

it("shows the Sign in form when opening the dialog from home after its check finished", () => {
  const history = Router.memoryHistory(Routes.Home.href());
  const actions: AuthAction[] = [];

  return Effect.gen(function* () {
    const router = yield* Router.Router;
    const page = yield* Play.make(App, { route: Routes.Home() });

    yield* page.expect(Locator.attr("href", "/auth/sign-in")).toHaveText("Sign in");

    yield* router.push(Routes.SignIn());
    yield* page.expect(heading).toHaveText("Sign in");
    yield* page.expect(form).toExist();
    expect(actions).toEqual([AuthAction.GetSession()]);
  }).pipe(
    Effect.scoped,
    Effect.provide([
      TestHost.layer(),
      ApiClientLayer,
      Router.memory({ routes: Routes, history }),
      fakeAuth((action) => {
        actions.push(action);

        return signedOut;
      }),
    ]),
    Effect.runPromise,
  );
});

it("replaces the dialog history entry and keeps signed-in users on the dashboard", () => {
  const history = Router.memoryHistory("/");
  let session = signedOut;

  return Effect.gen(function* () {
    const router = yield* Router.Router;
    const page = yield* Play.make(App, { route: Routes.Home() });

    yield* page.expect(dialog).toHaveCount(0);

    yield* router.push(Routes.SignIn());
    yield* page.expect(heading).toHaveText("Sign in");

    yield* page.click("Create an account");
    yield* page.expect(heading).toHaveText("Sign up");
    expect(history.entries()).toEqual(["/", "/auth/sign-up"]);

    yield* page.click(close);
    yield* page.expect(dialog).toHaveCount(0);
    expect(history.current().url).toBe("/");

    yield* router.forward;
    yield* page.expect(heading).toHaveText("Sign up");

    session = signedIn;
    yield* submit(page, { email, name: "Robin", password: "test-password" });
    yield* page.expect(dashboard).toExist();
    expect(history.entries()).toEqual(["/", "/dashboard"]);

    yield* router.back;
    yield* page.expect(dialog).toHaveCount(0);
    yield* page.expect(dashboard).toExist();
    expect(history.current().url).toBe("/dashboard");
  }).pipe(
    Effect.scoped,
    Effect.provide([
      TestHost.layer(),
      ApiClientLayer,
      Router.memory({ routes: Routes, history }),
      fakeAuth(() => session),
    ]),
    Effect.runPromise,
  );
});

it("submits an explicit signup and signs out", () =>
  run(
    "SignUp",
    [signedOut, signedIn, signedOut],
    Effect.fnUntraced(function* (page, actions) {
      yield* page.expect(Locator.text("Username")).toExist();
      yield* page.expect(Locator.attr("name", "name")).toHaveAttribute("autocomplete", "nickname");
      yield* page.expect(Locator.attr("name", "name")).toHaveAttribute("placeholder", "Your name at the park");
      yield* page.expect(Locator.attr("name", "email")).toHaveAttribute("placeholder", "Your email address");
      yield* page.expect(Locator.attr("autocomplete", "new-password")).toHaveAttribute("placeholder", "At least 8 characters");

      yield* submit(page, { name: " Robin ", email, password: "test-password" });
      expect(actions[1]).toMatchObject({
        _tag: "SignUp",
        name: "Robin",
        email,
      });

      yield* page.expect(dashboard).toExist();
      yield* page.expect(Locator.attr("class", "account__header")).toExist();
      yield* page.expect(greeting).toExist();
      yield* page.expect(Locator.text("Upcoming")).toExist();
      yield* page.expect(Locator.text("My Parks")).toExist();
      yield* page.expect(Locator.text("Brookline, MA")).toHaveCount(3);
      yield* page.expect(Locator.attr("href", "/parks/griggs-park1")).toHaveCount(1);
      yield* page.expect(profile).toHaveAttribute("aria-expanded", "false");

      yield* page.fire(profile, "mousedown", { button: 0, pointerType: "mouse" });
      yield* page.expect(profile).toHaveAttribute("aria-expanded", "true");
      yield* page.expect(Locator.text(email)).toExist();
      yield* page.expect(Locator.className("profile__username")).toHaveText("Robin");
      yield* page.expect(Locator.className("profile__email")).toHaveText(email);
      yield* page.expect(Locator.attr("role", "menuitem")).toHaveCount(2);
      yield* page.expect(signOutItem).toHaveText("Sign out");

      yield* page.click(signOutItem);
      expect(actions[2]?._tag).toBe("SignOut");
      yield* page.expect(Locator.attr("href", "/auth/sign-in")).toHaveText("Sign in");
    }),
  ));

it.each([
  ["Dashboard", "/dashboard"],
  ["Locations", "/parks"],
  ["Location", "/parks"],
  ["Profile", "/profile"],
] as const)("renders one main navigation with the active link for %s", (screen, active) =>
  run(
    screen,
    [signedIn],
    Effect.fnUntraced(function* (page) {
      yield* page.expect(Locator.attr("aria-label", "Main")).toHaveCount(1);
      yield* page.expect(Locator.className("account__tab")).toHaveCount(3);
      yield* page.expect(Locator.attr("aria-current", "page")).toHaveAttribute("href", active);
    }),
  ));

it("filters parks by address and resets search when opening a schedule", () =>
  run(
    "Locations",
    [signedIn],
    Effect.fnUntraced(function* (page) {
      yield* page.expect(greeting).toHaveCount(0);

      const search = Locator.attr("id", "parks-search");
      const rows = Locator.className("row");
      const count = Locator.className("parks__count");

      yield* page.expect(rows).toHaveCount(3);
      yield* page.expect(count).toHaveText("3 parks");

      yield* page.fire(search, "input", { value: "  sUMmit " });
      yield* page.expect(rows).toHaveCount(1);
      yield* page.expect(count).toHaveText("1 park");
      yield* page.expect(rows).toHaveAttribute("href", "/parks/corey-hill01");

      yield* page.fire(search, "input", { value: "Griggs Park, Brookline" });
      yield* page.expect(rows).toHaveCount(1);
      yield* page.expect(rows).toHaveAttribute("href", "/parks/griggs-park1");

      const router = yield* Router.Router;

      yield* router.push(Routes.Location(griggs));
      yield* page.expect(schedule).toExist();
    }),
  ));

it("capitalizes the Home greeting while preserving the name's punctuation and internal capitals", () =>
  run(
    "Dashboard",
    [Effect.succeedSome({ id: robinId, email, name: "jack O'Neil" })],
    Effect.fnUntraced(function* (page) {
      yield* page.expect(Locator.text("Hey, Jack O'Neil")).toExist();
    }),
  ));

it("keeps the Home greeting off Profile", () =>
  run(
    "Profile",
    [signedIn],
    Effect.fnUntraced(function* (page) {
      yield* page.expect(Locator.attr("aria-label", "Profile")).toExist();
      yield* page.expect(greeting).toHaveCount(0);
    }),
  ));

it("links to the protected profile and closes the menu when selected", () =>
  run(
    "Dashboard",
    [signedIn],
    Effect.fnUntraced(function* (page) {
      yield* page.fire(profile, "mousedown", { button: 0, pointerType: "mouse" });
      yield* page.expect(profile).toHaveAttribute("aria-expanded", "true");
      yield* page.expect(profileItem).toHaveText("Profile");
      yield* page.expect(profileItem).toHaveAttribute("href", "/profile");

      yield* page.click(profileItem);
      yield* page.expect(profile).toHaveAttribute("aria-expanded", "false");
    }),
  ));

it("follows the profile link when Space is pressed on it", () =>
  run(
    "Dashboard",
    [signedIn],
    Effect.fnUntraced(function* (page, _actions, history) {
      yield* page.fire(profile, "click", { pointerType: "touch" });
      yield* page.fire(profileItem, "keydown", { key: " ", repeat: true });
      expect(history.current().url).toBe("/dashboard");

      yield* page.fire(profileItem, "keydown", { key: " " });
      expect(history.current().url).toBe("/profile");
    }),
  ));

it("leaves the profile button enabled while signing out, so it keeps the focus", () =>
  run(
    "Dashboard",
    [signedIn, Effect.never],
    Effect.fnUntraced(function* (page) {
      yield* page.fire(profile, "click", { pointerType: "touch" });
      yield* page.click(signOutItem);
      yield* page.expect(profile).toHaveAttribute("aria-busy", "true");
      yield* page.expect(profile).toHaveAttribute("disabled", false);
    }),
  ));

it("closes the profile menu and preserves the dashboard if sign-out fails", () =>
  run(
    "Dashboard",
    [signedIn, unavailable, signedIn, signedOut],
    Effect.fnUntraced(function* (page) {
      yield* page.fire(profile, "click", { pointerType: "touch" });
      yield* page.click(signOutItem);
      yield* page.expect(profile).toHaveAttribute("aria-expanded", "false");
      yield* page.expect(dashboard).toExist();
      yield* page.expect(Locator.attr("role", "alert")).toHaveText(unavailableMessage);

      const router = yield* Router.Router;

      yield* router.push(Routes.Locations());
      yield* page.expect(Locator.attr("role", "alert")).toHaveCount(0);

      yield* router.push(Routes.Dashboard());
      yield* page.fire(profile, "click", { pointerType: "touch" });
      yield* page.click(signOutItem);
      yield* page.expect(profile).toHaveCount(0);
      yield* page.expect(Locator.attr("href", "/auth/sign-in")).toExist();
    }),
  ));

it("retains the password form after a failed sign-in", () =>
  run(
    "SignIn",
    [signedOut, unavailable, signedOut, signedIn],
    Effect.fnUntraced(function* (page, actions) {
      yield* submit(page);
      yield* page.expect(Locator.attr("role", "alert")).toHaveText(unavailableMessage);

      yield* page.fire(form, "submit");
      expect(actions[3]?._tag).toBe("SignIn");
      yield* page.expect(dashboard).toExist();
    }),
  ));

it("signs in when the first session check failed", () =>
  run(
    "SignIn",
    [unavailable, signedIn],
    Effect.fnUntraced(function* (page) {
      yield* submit(page);
      yield* page.expect(dashboard).toExist();
    }),
  ));

it("stays signed in when the first session check answers late", () => {
  const release = Deferred.makeUnsafe();

  return run(
    "SignIn",
    [Effect.andThen(Deferred.await(release), signedOut), signedIn, signedIn],
    Effect.fnUntraced(function* (page) {
      yield* submit(page);
      yield* Deferred.succeed(release, undefined);
      yield* page.expect(dashboard).toExist();
      yield* page.expect(profile).toExist();
    }),
  );
});

it.each([
  ["Home", "/"],
  ["SignIn", "/auth/sign-in"],
  ["SignUp", "/auth/sign-up"],
] as const)("replaces %s with the dashboard for an existing session", (screen, path) => {
  expect(Routes[screen].href()).toBe(path);

  return run(
    screen,
    [signedIn],
    Effect.fnUntraced(function* (page, _, history) {
      yield* page.expect(dashboard).toExist();
      yield* page.expect(dialog).toHaveCount(0);
      expect(history.entries()).toEqual(["/dashboard"]);
    }),
  );
});

it("keeps a signed-in profile deep link on the profile page", () =>
  run(
    "Profile",
    [signedIn],
    Effect.fnUntraced(function* (page, _, history) {
      yield* page.expect(Locator.className("account__header")).toExist();
      yield* page.expect(Locator.className("account__home")).toHaveAttribute("href", "/dashboard");
      yield* page.expect(Locator.tag("main")).toHaveAttribute("aria-label", "Profile");
      yield* page.expect(Locator.tag("h1")).toHaveText("Robin");
      yield* page.expect(dashboard).toHaveCount(0);
      expect(history.entries()).toEqual(["/profile"]);
    }),
  ));

it.each(["Dashboard", "Profile"] as const)(
  "replaces a signed-out %s deep link with the landing page",
  (screen) =>
    run(
      screen,
      [signedOut],
      Effect.fnUntraced(function* (page, _, history) {
        yield* page.expect(Locator.attr("href", "/auth/sign-in")).toHaveText("Sign in");
        yield* page.expect(dialog).toHaveCount(0);
        expect(history.entries()).toEqual(["/"]);
      }),
    ),
);

it.each([
  ["Dashboard", "Dashboard, Pawtiful"],
  ["Profile", "Profile, Pawtiful"],
  ["Locations", "Parks, Pawtiful"],
  ["Location", "Griggs Park, Pawtiful"],
] as const)("titles the %s page", (screen, title) =>
  run(
    screen,
    [signedIn],
    Effect.fnUntraced(function* (page) {
      yield* page.expect(Locator.className("page")).toExist();
      expect(page.root.head().title).toBe(title);
    }),
  ));

it("shows a park to a signed-out visitor", () =>
  run(
    "Location",
    [signedOut],
    Effect.fnUntraced(function* (page, _, history) {
      yield* page.expect(schedule).toExist();
      yield* page.expect(profile).toHaveCount(0);
      yield* page.expect(Locator.className("account__home")).toHaveAttribute("href", "/");
      yield* page.expect(Locator.className("account__tab")).toHaveCount(1);
      expect(history.entries()).toEqual(["/parks/griggs-park1"]);
    }),
  ));

it("shows the saved star immediately and enables it once the session resolves", () => {
  const session = Deferred.makeUnsafe<Effect.Success<AuthAnswer>, Effect.Error<AuthAnswer>>();

  return run(
    "Location",
    [Deferred.await(session)],
    Effect.fnUntraced(function* (page) {
      yield* page.expect(schedule).toExist();
      yield* page.expect(Locator.attr("href", "/auth/sign-in")).toHaveCount(0);
      yield* page.expect(profile).toHaveCount(0);
      yield* page.expect(Locator.attr("aria-pressed", "true")).toExist();
      yield* page.expect(Locator.className("parks__star")).toHaveAttribute("disabled", "");

      yield* Deferred.complete(session, signedIn);
      yield* page.expect(profile).toExist();
      yield* page.expect(Locator.attr("aria-pressed", "true")).toExist();
      yield* page.expect(Locator.attr("disabled")).toHaveCount(0);
    }),
  );
});

it("keeps the public schedule usable when the session check fails", () =>
  run(
    "Location",
    [unavailable, signedOut],
    Effect.fnUntraced(function* (page) {
      yield* page.expect(Locator.attr("role", "alert")).toHaveText(unavailableMessage);
      yield* page.expect(schedule).toExist();
      yield* page.expect(Locator.attr("href", "/auth/sign-in")).toHaveCount(0);

      yield* page.click("Retry session");
      yield* page.expect(schedule).toExist();
      yield* page.expect(Locator.attr("href", "/auth/sign-in")).toHaveText("Sign in");
    }),
  ));

it("signs in over a park, returns to it and stays there after signing out", () =>
  run(
    "Location",
    [signedOut, signedIn, signedOut],
    Effect.fnUntraced(function* (page, _, history) {
      const router = yield* Router.Router;

      yield* router.push(Routes.SignIn());
      yield* page.expect(dialog).toExist();
      yield* page.expect(schedule).toExist();
      yield* page.expect(Locator.attr("class", "landing")).toHaveCount(0);

      yield* submit(page);
      yield* page.expect(dialog).toHaveCount(0);
      yield* page.expect(profile).toExist();
      expect(history.current().url).toBe("/parks/griggs-park1");

      yield* page.fire(profile, "click", { pointerType: "touch" });
      yield* page.click(signOutItem);
      yield* page.expect(profile).toHaveCount(0);
      expect(history.current().url).toBe("/parks/griggs-park1");
    }),
  ));

it("goes back to the page before the park after signing in over it", () =>
  run(
    "Locations",
    [signedOut, signedIn],
    Effect.fnUntraced(function* (page, _, history) {
      const router = yield* Router.Router;

      yield* router.push(Routes.Location(griggs));
      yield* router.push(Routes.SignIn());
      yield* submit(page);
      yield* page.expect(dialog).toHaveCount(0);
      expect(history.current().url).toBe("/parks/griggs-park1");

      yield* router.back;
      yield* page.expect(Locator.attr("id", "parks-search")).toExist();
      expect(history.current().url).toBe("/parks");
    }),
  ));

it("closes the dialog onto the park that opened it", () =>
  run(
    "Location",
    [signedOut],
    Effect.fnUntraced(function* (page, _, history) {
      const router = yield* Router.Router;

      yield* router.push(Routes.SignIn());
      yield* page.click(close);
      yield* page.expect(dialog).toHaveCount(0);
      yield* page.expect(schedule).toExist();
      expect(history.current().url).toBe("/parks/griggs-park1");
    }),
  ));

it.each([
  { visitor: "a signed-in User", link: "/nope", session: signedIn, end: "/dashboard" },
  { visitor: "a signed-out visitor", link: "/nope", session: signedOut, end: "/" },
  { visitor: "a signed-in User", link: "/parks/missing-park", session: signedIn, end: "/dashboard" },
])("takes $visitor home from $link", ({ link, session, end }) =>
  run(
    "Locations",
    [session],
    Effect.fnUntraced(function* (page, _, history) {
      const router = yield* Router.Router;
      const lost = Locator.text("Page not found");

      yield* page.expect(Locator.attr("href", "/parks/griggs-park1")).toExist();
      yield* router.push(Option.getOrThrow(Routes.parse(link)));
      yield* page.expect(lost).toExist();
      yield* page.expect(Locator.text("Back to home")).toHaveAttribute("href", "/");
      yield* router.push(Routes.Home());
      yield* page.expect(lost).toHaveCount(0);
      expect(history.current().url).toBe(end);
    }),
  ));

it("closes the dialog before the browser has gone back, so a second click can’t go back again", () => {
  const history = Router.memoryHistory("/parks");
  const go = vi.fn<(delta: number) => void>();

  return Effect.gen(function* () {
    const router = yield* Router.Router;
    const page = yield* mount("Locations");

    yield* router.push(Routes.Location(griggs));
    yield* router.push(Routes.SignIn());
    yield* page.click(close);
    yield* page.expect(dialog).toHaveCount(0);
    yield* page.expect(schedule).toExist();
    expect(go.mock.calls).toEqual([[-1]]);
  }).pipe(
    Effect.scoped,
    Effect.provide([
      TestHost.layer(),
      ApiClientLayer,
      TestHtmlHost.layer(),
      Router.memory({ routes: Routes, history: { ...history, go } }),
      fakeAuth(() => signedOut),
    ]),
    Effect.runPromise,
  );
});

it("leaves the dashboard when a recheck finds the session expired", () =>
  run(
    "Dashboard",
    [signedIn, signedOut],
    Effect.fnUntraced(function* (page, _, history) {
      yield* page.expect(dashboard).toExist();

      yield* returnToTab;
      yield* page.expect(Locator.attr("href", "/auth/sign-in")).toExist();
      yield* page.expect(profile).toHaveCount(0);
      expect(history.entries()).toEqual(["/"]);
    }),
  ));

it("keeps the User signed in when a recheck fails", () =>
  run(
    "Dashboard",
    [signedIn, unavailable],
    Effect.fnUntraced(function* (page) {
      yield* returnToTab;
      yield* page.expect(dashboard).toExist();
      yield* page.expect(profile).toExist();
    }),
  ));

it("explains invalid fields without asking the server", () =>
  run(
    "SignUp",
    [signedOut],
    Effect.fnUntraced(function* (page) {
      const invalid = Locator.className("field__error");

      yield* page.expect(invalid).toHaveCount(0);

      yield* submit(page, { name: "  ", email: "robin", password: "short" });
      yield* page.expect(invalid).toHaveCount(3);
      yield* page.expect(Locator.text("Enter a username.")).toExist();
      yield* page.expect(Locator.text("Email must be a valid address")).toExist();
      yield* page.expect(Locator.text("Password must be at least 8 characters")).toExist();
      yield* page.expect(Locator.attr("name", "email")).toHaveAttribute("aria-invalid", "true");
      yield* page.expect(Locator.attr("name", "email")).toHaveAttribute("aria-required", "true");

      yield* page.fire(Locator.attr("name", "email"), "input", { value: email });
      yield* page.expect(invalid).toHaveCount(2);
    }),
  ));

it.each([
  ["succeeds", signedOut],
  ["fails", unavailable],
])("keeps what is typed when a later session check %s", (_, later) =>
  run(
    "SignIn",
    [signedOut, later, signedIn],
    Effect.fnUntraced(function* (page, actions) {
      yield* page.fire(Locator.attr("name", "email"), "input", { value: email });

      yield* returnToTab;

      yield* submit(page, { password: "test-password" });
      yield* page.expect(dashboard).toExist();
      expect(actions[2]).toMatchObject({ _tag: "SignIn", email });
    }),
  ));

it("finishes signing out after the User moves to another page", () => {
  const release = Deferred.makeUnsafe();

  return run(
    "Dashboard",
    [signedIn, Effect.andThen(Deferred.await(release), signedOut)],
    Effect.fnUntraced(function* (page) {
      const router = yield* Router.Router;

      yield* page.fire(profile, "click", { pointerType: "touch" });
      yield* page.click(signOutItem);
      yield* router.push(Routes.Locations());
      yield* page.expect(profile).toHaveAttribute("aria-busy", "true");

      yield* Deferred.succeed(release, undefined);
      yield* page.expect(profile).toHaveCount(0);
      yield* page.expect(Locator.attr("href", "/auth/sign-in")).toExist();
    }),
  );
});

it("reports a failed sign-out on the page the User moved to", () => {
  const release = Deferred.makeUnsafe();

  return run(
    "Dashboard",
    [signedIn, Effect.andThen(Deferred.await(release), unavailable), signedIn],
    Effect.fnUntraced(function* (page) {
      const router = yield* Router.Router;

      yield* page.fire(profile, "click", { pointerType: "touch" });
      yield* page.click(signOutItem);
      yield* router.push(Routes.Locations());
      yield* Deferred.succeed(release, undefined);
      yield* page.expect(Locator.attr("role", "alert")).toHaveText(unavailableMessage);

      yield* router.back;
      yield* page.expect(dashboard).toExist();
      yield* page.expect(profile).toHaveAttribute("aria-busy", false);
      yield* page.expect(Locator.attr("role", "alert")).toHaveCount(0);
    }),
  );
});

it("drops a sign-out error once the session turns out to be gone", () =>
  run(
    "Locations",
    [signedIn, unavailable, signedOut],
    Effect.fnUntraced(function* (page) {
      yield* page.fire(profile, "click", { pointerType: "touch" });
      yield* page.click(signOutItem);
      yield* page.expect(Locator.attr("href", "/auth/sign-in")).toExist();
      yield* page.expect(Locator.attr("role", "alert")).toHaveCount(0);
    }),
  ));

it("keeps the profile menu closed after a new sign-in", () =>
  run(
    "Locations",
    [signedIn, signedOut, signedIn],
    Effect.fnUntraced(function* (page) {
      const router = yield* Router.Router;

      yield* page.fire(profile, "click", { pointerType: "touch" });
      yield* page.expect(profile).toHaveAttribute("aria-expanded", "true");
      yield* returnToTab;
      yield* page.expect(profile).toHaveCount(0);

      yield* router.push(Routes.SignIn());
      yield* submit(page);
      yield* page.expect(profile).toHaveAttribute("aria-expanded", "false");
    }),
  ));

it("closes the profile menu when moving between parks", () =>
  run(
    "Location",
    [signedIn],
    Effect.fnUntraced(function* (page) {
      const router = yield* Router.Router;

      yield* page.fire(profile, "click", { pointerType: "touch" });
      yield* router.push(Routes.Locations());
      yield* page.expect(profile).toHaveAttribute("aria-expanded", "false");
    }),
  ));

it("rechecks an old session on the next page", () =>
  run(
    "Locations",
    [signedIn, signedOut],
    Effect.fnUntraced(function* (page, actions, history) {
      const router = yield* Router.Router;

      yield* router.push(Routes.Location(griggs));
      yield* page.expect(profile).toExist();
      expect(actions).toHaveLength(1);

      yield* TestClock.adjust(Duration.minutes(2));
      yield* router.push(Routes.Dashboard());
      yield* page.expect(profile).toHaveCount(0);
      expect(history.current().url).toBe("/");
    }),
  ));

it("finds the dashboard after the User signs in from another tab", () =>
  run(
    "Profile",
    [signedIn, signedOut, signedIn],
    Effect.fnUntraced(function* (page, _, history) {
      const router = yield* Router.Router;

      yield* router.push(Routes.Locations());
      yield* page.fire(profile, "click", { pointerType: "touch" });
      yield* page.click(signOutItem);
      yield* page.expect(profile).toHaveCount(0);

      yield* TestClock.adjust(Duration.minutes(2));
      yield* router.back;
      yield* page.expect(dashboard).toExist();
      expect(history.current().url).toBe("/dashboard");
    }),
  ));

it("keeps a late sign-out error away from the next session", () => {
  const release = Deferred.makeUnsafe();

  return run(
    "Locations",
    [signedIn, Effect.andThen(Deferred.await(release), unavailable), signedOut, signedIn, signedIn],
    Effect.fnUntraced(function* (page) {
      const router = yield* Router.Router;

      yield* page.fire(profile, "click", { pointerType: "touch" });
      yield* page.click(signOutItem);
      yield* returnToTab;
      yield* page.expect(profile).toHaveCount(0);

      yield* router.push(Routes.SignIn());
      yield* submit(page);
      yield* page.expect(profile).toExist();

      yield* Deferred.succeed(release, undefined);
      yield* page.expect(Locator.attr("role", "alert")).toHaveCount(0);
    }),
  );
});

it("signs in even if a session check that overlapped it fails", () => {
  const release = Deferred.makeUnsafe();

  return run(
    "SignIn",
    [signedOut, Effect.never, signedIn, Effect.andThen(Deferred.await(release), unavailable)],
    Effect.fnUntraced(function* (page) {
      yield* returnToTab;
      yield* submit(page);
      yield* Deferred.succeed(release, undefined);
      yield* page.expect(dialog).toHaveCount(0);
      yield* page.expect(dashboard).toExist();
    }),
  );
});

it.each([
  { error: new InvalidCredentials(), screen: "SignIn", fields: { email, password: "test-password" } },
  { error: new EmailTaken(), screen: "SignUp", fields: { name: "Robin", email, password: "test-password" } },
] as const)(
  "shows $error._tag until the email is edited",
  Effect.fnUntraced(
    function* ({ error, screen, fields }) {
      const page = yield* mount(screen);

      yield* submit(page, fields);
      yield* page.expect(Locator.text(error.message)).toExist();

      yield* page.fire(Locator.attr("name", "email"), "input", { value: "wren@example.com" });
      yield* page.expect(Locator.text(error.message)).toHaveCount(0);
    },
    (test, { screen }) =>
      test.pipe(
        Effect.scoped,
        Effect.provide([
          TestHost.layer(),
          ApiClientLayer,
          Router.memory({ routes: Routes, url: href(screen) }),
          Layer.mock(Auth, {
            getSession: () => signedOut,
            signIn: () => Effect.fail(new InvalidCredentials()),
            signUp: () => Effect.fail(new EmailTaken()),
          }),
        ]),
        Effect.runPromise,
      ),
  ),
);

it("holds the dashboard until a failed session check succeeds", () =>
  run(
    "Dashboard",
    [unavailable, signedIn],
    Effect.fnUntraced(function* (page) {
      yield* page.expect(Locator.attr("role", "alert")).toHaveText(unavailableMessage);
      yield* page.expect(profile).toHaveCount(0);
      yield* page.expect(Locator.text("Sign out")).toHaveCount(0);

      yield* page.click("Try again");
      yield* page.expect(dashboard).toExist();
    }),
  ));

it("lets a User leave a failed session check for the landing page", () =>
  run(
    "Dashboard",
    [unavailable, unavailable],
    Effect.fnUntraced(function* (page, _, history) {
      const router = yield* Router.Router;

      yield* page.expect(Locator.text("Go to the home page")).toHaveAttribute("href", "/");
      yield* router.push(Routes.Home());
      yield* page.expect(Locator.attr("class", "landing")).toExist();
      yield* page.expect(Locator.attr("role", "alert")).toHaveCount(0);
      expect(history.current().url).toBe("/");
    }),
  ));

const expectPending = Effect.fnUntraced(function* (screen: Screen) {
  const page = yield* mount(screen);

  const layout = Match.value(screen).pipe(
    Match.when("Home", () => "home" as const),
    Match.whenOr("SignIn", "SignUp", () => "dialog" as const),
    Match.whenOr("Dashboard", "Profile", () => "splash" as const),
    Match.whenOr("Locations", "Location", () => "parks" as const),
    Match.exhaustive,
  );
  const status = Locator.attr("role", "status");

  const landing = layout === "home" || layout === "dialog";
  yield* page.expect(Locator.attr("data-final-focus", "auth-dialog")).toHaveCount(landing ? 1 : 0);
  yield* page.expect(Locator.attr("class", "session-splash")).toHaveCount(layout === "splash" ? 1 : 0);
  yield* page.expect(Locator.attr("class", "account__header")).toHaveCount(layout === "parks" ? 1 : 0);
  yield* page.expect(Locator.attr("aria-label", "Main")).toHaveCount(layout === "parks" ? 1 : 0);
  yield* page.expect(dialog).toHaveCount(layout === "dialog" ? 1 : 0);
  yield* page.expect(form).toHaveCount(layout === "dialog" ? 1 : 0);
  yield* page.expect(profile).toHaveCount(0);
  yield* page.expect(Locator.text("Sign out")).toHaveCount(0);

  if (layout !== "parks") yield* page.expect(status).toHaveCount(layout === "splash" ? 1 : 0);
  if (layout === "splash") yield* page.expect(status).toHaveText("Checking your session…");
});

it.each(["Home", "SignIn", "SignUp", "Dashboard", "Profile", "Locations", "Location"] as const)(
  "shows public pages without private controls while restoring %s",
  (screen) =>
    expectPending(screen).pipe(
      Effect.scoped,
      Effect.provide([
        TestHost.layer(),
        ApiClientLayer,
        Router.memory({ routes: Routes, url: href(screen) }),
        fakeAuth(() => Effect.never),
      ]),
      Effect.runPromise,
    ),
);

it("links an upcoming Visit to the park’s local day and describes attendance", () => {
  const sam = Effect.succeedSome({ id: samId, name: "Sam", email: "sam@example.com" });
  let response = Promise.withResolvers<Response>();
  const guests = [guestNamed("Wren"), guestNamed("Otis")];
  vi.stubGlobal("fetch", (url: URL) => {
    if (url.pathname === "/api/guests") return Promise.resolve(Response.json([...guests, guestNamed("Pip")]));
    if (url.pathname === "/api/visits") return response.promise.then((answer) => answer.clone());
    return Promise.resolve(locationResponse(url, locations, []));
  });
  return run("Dashboard", [signedIn, sam], Effect.fnUntraced(function* (page) {
    yield* page.expect(Locator.text("Loading upcoming visits…")).toExist();
    const event = eventAt("2026-12-19T00:00:00.000Z", []);
    response.resolve(Response.json([{
      ...event,
      id: crypto.randomUUID(),
      userId: robinId,
      eventId: event.id,
      guestIds: Array.map(guests, ({ id }) => id),
      event: { ...event, location: griggsPark },
    }]));
    yield* page.expect(Locator.attr("href", `/parks/${griggsPark.id}?day=2026-12-18`)).toHaveCount(1);
    yield* page.expect(Locator.attr("alt", "Wren")).toHaveCount(1);
    yield* page.expect(Locator.attr("alt", "Otis")).toHaveCount(1);
    yield* page.expect(Locator.attr("alt", "Pip")).toHaveCount(0);
    yield* page.expect(Locator.text("Friday, Dec 18")).toExist();
    yield* page.expect(Locator.text("7:00 pm")).toExist();
    const attendance = Locator.text("Wren and Otis are going");
    yield* page.expect(attendance).toExist();
    yield* page.expect(Locator.className("upcoming__names")).toHaveText("Wren and Otis");
    yield* page.expect(Locator.className("avatar--more")).toHaveCount(0);

    response = Promise.withResolvers<Response>();
    yield* returnToTab;
    yield* page.expect(Locator.text("Hey, Sam")).toExist();
    yield* page.expect(attendance).toHaveCount(0);
    response.resolve(Response.json([]));
    yield* page.expect(Locator.text("No visits coming up")).toExist();
  }));
});

it.each([
  { count: 1, summary: undefined, photos: 1, more: undefined, description: "Ash is going" },
  { count: 3, summary: "Ash, Bea, and Cleo", photos: 3, more: undefined, description: "Ash, Bea, and Cleo are going" },
  { count: 4, summary: "Ash, Bea, Cleo, and Dot", photos: 4, more: undefined, description: "Ash, Bea, Cleo, and Dot are going" },
  { count: 5, summary: "Ash, Bea, Cleo, and 2 more", photos: 3, more: "+2", description: "Ash, Bea, Cleo, Dot, and Enzo are going" },
  {
    count: 10,
    summary: "Ash, Bea, Cleo, and 7 more",
    photos: 3,
    more: "+7",
    description: "Ash, Bea, Cleo, Dot, Enzo, Fig, Gus, Hank, Iggy, and Juno are going",
  },
])("fits $count Guests in one upcoming Visit row", ({ count, summary, photos, more, description }) => {
  const all = Array.map(["Ash", "Bea", "Cleo", "Dot", "Enzo", "Fig", "Gus", "Hank", "Iggy", "Juno"], guestNamed);
  const guests = Array.take(all, count);
  const event = eventAt("2026-12-19T00:00:00.000Z", []);
  const visit = {
    ...event,
    id: crypto.randomUUID(),
    userId: robinId,
    eventId: event.id,
    guestIds: Array.map(guests, ({ id }) => id),
    event: { ...event, location: griggsPark },
  };
  vi.stubGlobal("fetch", (url: URL) => {
    if (url.pathname === "/api/guests") return Promise.resolve(Response.json(guests));
    if (url.pathname === "/api/visits") return Promise.resolve(Response.json([visit]));
    return Promise.resolve(locationResponse(url, locations, []));
  });

  return run("Dashboard", [signedIn], Effect.fnUntraced(function* (page) {
    const row = Locator.attr("href", `/parks/${griggsPark.id}?day=2026-12-18`);
    const names = Locator.className("upcoming__names");
    const overflow = Locator.className("avatar--more");

    yield* page.expect(Locator.text(description)).toExist();
    yield* page.expect(row).toHaveCount(1);
    yield* page.expect(Locator.tag("img").pipe(Locator.inside(Locator.className("row__tile")))).toHaveCount(photos);
    yield* summary === undefined ? page.expect(names).toHaveCount(0) : page.expect(names).toHaveText(summary);
    yield* more === undefined ? page.expect(overflow).toHaveCount(0) : page.expect(overflow).toHaveText(more);
  }));
});

it("distinguishes a failed Visit request from an empty schedule", () => {
  vi.stubGlobal("fetch", (url: URL) =>
    Promise.resolve(url.pathname === "/api/visits" ? Response.json({}, { status: 500 }) : locationResponse(url, locations, [])),
  );
  return run("Dashboard", [signedIn], Effect.fnUntraced(function* (page) {
    yield* page.expect(Locator.text("We couldn’t load your visits. Please refresh the page.")).toExist();
    yield* page.expect(Locator.text("No visits coming up")).toHaveCount(0);
  }));
});

it("reuses upcoming Visits on a quick return to the dashboard", () => {
  const upcoming = vi.fn(() => Response.json([]));
  vi.stubGlobal("fetch", (url: URL) =>
    Promise.resolve(url.pathname === "/api/visits" ? upcoming() : locationResponse(url, locations, [])),
  );

  return run("Dashboard", [signedIn], Effect.fnUntraced(function* (page) {
    const router = yield* Router.Router;
    yield* page.expect(Locator.text("No visits coming up")).toExist();
    yield* router.push(Routes.Locations());
    yield* page.expect(Locator.text("Upcoming")).toHaveCount(0);
    yield* router.push(Routes.Dashboard());
    yield* page.expect(Locator.text("No visits coming up")).toExist();
    expect(upcoming).toHaveBeenCalledTimes(1);
  }));
});
