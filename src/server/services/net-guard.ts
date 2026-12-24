/**
 * Keeps links from reaching this computer or the local network (SSRF). A posting link is untrusted: it
 * must never read a router's admin page, another local app or a cloud metadata service. Checks the
 * address itself (IPv4, IPv6, IPv4-mapped IPv6) and every address a name resolves to.
 */
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

const ipv4ToInt = (ip: string) => ip.split('.').reduce((n, part) => n * 256 + Number(part), 0);
const inRange = (ip: string, base: string, bits: number) =>
  bits === 0 || ipv4ToInt(ip) >>> (32 - bits) === ipv4ToInt(base) >>> (32 - bits);

/** Ranges that are not the public internet: loopback, private, link-local, CGNAT, multicast, reserved. */
const PRIVATE_V4: [string, number][] = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
];

/** Expands an IPv6 address to its eight 16-bit groups. */
function ipv6Groups(ip: string): number[] {
  let text = ip
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .split('%')[0];
  // A trailing dotted IPv4 (::ffff:1.2.3.4) becomes two groups.
  const v4 = /(\d+\.\d+\.\d+\.\d+)$/.exec(text);
  if (v4) {
    const n = ipv4ToInt(v4[1]);
    text = text.replace(v4[1], `${(n >>> 16).toString(16)}:${(n & 0xffff).toString(16)}`);
  }
  const [head, tail] = text.split('::');
  const a = head ? head.split(':') : [];
  const b = tail !== undefined && tail ? tail.split(':') : [];
  const missing = tail === undefined ? 0 : 8 - a.length - b.length;
  return [...a, ...Array(missing).fill('0'), ...b].map((g) => parseInt(g || '0', 16));
}

/** True for any address that is not on the public internet. */
export function isPrivateAddress(address: string): boolean {
  const ip = address.replace(/^\[|\]$/g, '');
  const kind = isIP(ip);
  if (kind === 4) return PRIVATE_V4.some(([base, bits]) => inRange(ip, base, bits));
  if (kind !== 6) return true; // Not an address: treat as unsafe.
  const g = ipv6Groups(ip);
  // IPv4-mapped (::ffff:a.b.c.d) and IPv4-compatible (::a.b.c.d): judge the IPv4 inside.
  if (g.slice(0, 5).every((x) => x === 0) && (g[5] === 0xffff || g[5] === 0)) {
    const v4 = `${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`;
    return g[5] === 0 && g[6] === 0 && g[7] <= 1 ? true : isPrivateAddress(v4);
  }
  return (
    (g[0] & 0xfe00) === 0xfc00 || // unique local fc00::/7
    (g[0] & 0xffc0) === 0xfe80 || // link-local fe80::/10
    (g[0] & 0xff00) === 0xff00 || // multicast
    (g[0] === 0x2001 && g[1] === 0x0db8) || // documentation
    (g[0] === 0x0064 && g[1] === 0xff9b) // NAT64 (wraps IPv4)
  );
}

/** Throws when a host is, or resolves to, a non-public address. */
export async function assertPublicHost(hostname: string, error: () => Error): Promise<void> {
  const host = hostname.replace(/^\[|\]$/g, '');
  if (isIP(host)) {
    if (isPrivateAddress(host)) throw error();
    return;
  }
  if (/^localhost$|\.localhost$|\.local$|\.internal$|\.home\.arpa$/i.test(host)) throw error();
  let addresses: { address: string }[];
  try {
    addresses = await lookup(host, { all: true, verbatim: true });
  } catch {
    return; // Unknown names fail later when connecting.
  }
  if (!addresses.length || addresses.some((a) => isPrivateAddress(a.address))) throw error();
}
