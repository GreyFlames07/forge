import { generateKeyPairSync, createPrivateKey } from "node:crypto";
import { readFile, writeFile, chmod, rename, rm } from "node:fs/promises";
import { parse } from "dotenv";

// Idempotent local preparation; never rotate an existing authority key implicitly.
const file = new URL("../.env", import.meta.url);
const source = await readFile(file, "utf8");
const env = parse(source);
const origin = new URL(env.APP_ORIGIN);
if (!["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname))
  throw new Error("local:prepare only operates on a localhost configuration.");
if (env.ENTITLEMENT_PRIVATE_KEY || env.ENTITLEMENT_KEY_ID) {
  if (!env.ENTITLEMENT_PRIVATE_KEY || !env.ENTITLEMENT_KEY_ID)
    throw new Error(
      "Signing configuration is incomplete; preserve the existing key and repair it.",
    );
  if (
    createPrivateKey(env.ENTITLEMENT_PRIVATE_KEY).asymmetricKeyType !==
    "ed25519"
  )
    throw new Error("The existing signing key must be Ed25519.");
  await chmod(file, 0o600);
  console.log("Existing local signing identity preserved.");
} else {
  const { privateKey } = generateKeyPairSync("ed25519");
  const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  const cleaned = source
    .split("\n")
    .filter((line) => !/^ENTITLEMENT_(PRIVATE_KEY|KEY_ID)=/.test(line))
    .join("\n");
  await chmod(file, 0o600);
  const temporary = new URL(`../.env.prepare-${process.pid}`, import.meta.url);
  try {
    await writeFile(
      temporary,
      cleaned +
        `\nENTITLEMENT_KEY_ID=local-v1\nENTITLEMENT_PRIVATE_KEY=${JSON.stringify(pem)}\n`,
      { mode: 0o600, flag: "wx" },
    );
    await rename(temporary, file);
  } finally {
    await rm(temporary, { force: true });
  }
  console.log(
    "Local signing identity saved in ignored .env (permissions 0600). No secret was printed.",
  );
}

// @forge:code
// id: commercial_prepare_local
// name: Commercial Prepare Local
// description: Restrict signing-key preparation to loopback configuration, preserve existing Ed25519
//   keys and write new settings privately.
// component: component:repository_release_tools
// @forge:end
