const MODULE_PATH_PATTERN =
  /(?:^|\/)packages\/core\/src\/modules\/([^/]+)\/(.+)$/;
const IMPL_PATH_PATTERN = /(?:^|\/)modules\/([^/]+)\/impl(?:\/|$)/;
const EXTENSION_PATTERN = /\.(?:[cm]?[jt]sx?)$/;

const CONTRACT_FILES = new Set([
  "schema.ts",
  "errors.ts",
  "service.ts",
  "sql.ts",
]);
const IMPL_FILES = new Set(["row.ts", "layer.ts"]);

export interface ModulePath {
  readonly module: string;
  readonly rest: string;
}

export function toPosixPath(path: string): string {
  return path.replaceAll("\\", "/");
}

export function pathSegments(path: string): readonly string[] {
  return toPosixPath(path)
    .split("/")
    .filter((segment) => segment !== "" && segment !== ".");
}

export function modulePathOf(filename: string): ModulePath | null {
  const match = MODULE_PATH_PATTERN.exec(toPosixPath(filename));
  if (match === null) return null;
  return { module: match[1] ?? "", rest: match[2] ?? "" };
}

export function hasTestSegment(path: string): boolean {
  return pathSegments(path).includes("__tests__");
}

export function fileBaseName(rest: string): string {
  const segments = pathSegments(rest);
  return segments.at(-1) ?? "";
}

export function isContractFile(rest: string): boolean {
  return CONTRACT_FILES.has(fileBaseName(rest));
}

export function isImplFile(rest: string): boolean {
  return IMPL_FILES.has(fileBaseName(rest));
}

export function isUnderImpl(rest: string): boolean {
  return rest === "impl" || rest.startsWith("impl/");
}

function dirname(path: string): string {
  const separator = path.lastIndexOf("/");
  return separator <= 0 ? "/" : path.slice(0, separator);
}

export function normalizePath(path: string): string {
  const normalized = toPosixPath(path);
  const absolute = normalized.startsWith("/");
  const segments: string[] = [];

  for (const segment of normalized.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      if (segments.length > 0 && segments.at(-1) !== "..") {
        segments.pop();
      } else if (!absolute) {
        segments.push("..");
      }
      continue;
    }
    segments.push(segment);
  }

  const joined = segments.join("/");
  if (absolute) return `/${joined}`;
  return joined === "" ? "." : joined;
}

export function resolveImport(filename: string, specifier: string): string {
  if (!specifier.startsWith(".")) return specifier;
  return normalizePath(`${dirname(toPosixPath(filename))}/${specifier}`);
}

export function isSqlModuleSpecifier(specifier: string): boolean {
  const basename = pathSegments(specifier).at(-1);
  if (basename === undefined) return false;
  return basename.replace(EXTENSION_PATTERN, "") === "sql";
}

export function isDrizzleSpecifier(specifier: string): boolean {
  return specifier === "drizzle-orm" || specifier.startsWith("drizzle-orm/");
}

export function containsImplSegment(path: string): boolean {
  return pathSegments(path).includes("impl");
}

export function implModuleOf(path: string): string | null {
  const modulePath = modulePathOf(path);
  if (modulePath !== null && isUnderImpl(modulePath.rest))
    return modulePath.module;
  return IMPL_PATH_PATTERN.exec(toPosixPath(path))?.[1] ?? null;
}

export function isRestrictedContractFile(filename: string): boolean {
  const path = toPosixPath(filename);
  return (
    /(?:^|\/)contract\/schema\.ts$/.test(path) ||
    /(?:^|\/)contract\/errors\.ts$/.test(path) ||
    /(?:^|\/)contract\/variants\//.test(path) ||
    /(?:^|\/)modules\/api\/contract\//.test(path)
  );
}

export function isProjectionContract(rest: string): boolean {
  return /^contract\/(?:schedule|[^/]+\.projection)\.ts$/.test(rest);
}
