import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { Schema } from 'effect';

const run = promisify(execFile);

const tags = Schema.optional(Schema.NullOr(Schema.Array(Schema.String)));
const callerSchema = Schema.fromJsonString(
  Schema.Struct({ Node: Schema.Struct({ User: Schema.Number, Tags: tags }) }),
);
const statusSchema = Schema.fromJsonString(
  Schema.Struct({
    Self: Schema.Struct({
      UserID: Schema.Number,
      Tags: tags,
      TailscaleIPs: Schema.Array(Schema.String),
    }),
  }),
);

export type AskTailscale = (...args: string[]) => Promise<string>;

const askTailscale: AskTailscale = async (...args) =>
  (await run('tailscale', args, { timeout: 5_000 })).stdout;

async function thisComputer(ask: AskTailscale) {
  return Schema.decodeUnknownSync(statusSchema)(
    await ask('status', '--json', '--peers=false'),
  ).Self;
}

export async function tailscaleAddress(ask = askTailscale) {
  const address = (await thisComputer(ask)).TailscaleIPs.find((ip) =>
    ip.includes('.'),
  );
  if (address === undefined)
    throw new Error('Tailscale gave this computer no address.');
  return address;
}

export async function ownTailscaleDevice(address: string, ask = askTailscale) {
  const device = address.replace(/^::ffff:/u, '');
  try {
    const self = await thisComputer(ask);
    if (self.TailscaleIPs.includes(device)) return true;
    const { Node: caller } = Schema.decodeUnknownSync(callerSchema)(
      await ask('whois', '--json', device),
    );
    return (
      !caller.Tags?.length && !self.Tags?.length && caller.User === self.UserID
    );
  } catch {
    return false;
  }
}
