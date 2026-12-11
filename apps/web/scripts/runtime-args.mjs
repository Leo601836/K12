/**
 * Vinext uses --hostname for the local bind address. Accept --host as a
 * compatibility alias because it is the familiar Vite spelling and was used
 * by earlier project instructions.
 */
export function normalizeVinextDevArgs(args) {
  return remapBindAddress(args, {
    exactFlags: new Set(["--host"]),
    equalsFlags: ["--host="],
    targetFlag: "--hostname",
  });
}

/**
 * Wrangler reserves --host for an upstream origin; its local bind address is
 * --ip. Translate both Vinext spellings and the historical project spelling.
 */
export function normalizeWranglerDevArgs(args) {
  const normalized = remapBindAddress(args, {
    exactFlags: new Set(["--host", "--hostname", "-H"]),
    equalsFlags: ["--host=", "--hostname="],
    targetFlag: "--ip",
  });
  return normalized.map((argument) => (argument === "-p" ? "--port" : argument));
}

function remapBindAddress(args, { exactFlags, equalsFlags, targetFlag }) {
  return args.map((argument) => {
    if (exactFlags.has(argument)) return targetFlag;
    const prefix = equalsFlags.find((candidate) => argument.startsWith(candidate));
    return prefix ? `${targetFlag}=${argument.slice(prefix.length)}` : argument;
  });
}
