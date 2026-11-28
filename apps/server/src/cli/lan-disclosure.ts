import { LAN_TRANSPORT_DISCLOSURE } from '@porcelain/contracts/access/lan-disclosure';

export const LAN_DISCLOSURE = {
  heading: 'LAN sharing uses unencrypted HTTP.',
  details: LAN_TRANSPORT_DISCLOSURE,
  tailscaleCommand: 'porcelain share tailscale <hostname>',
};

export const LAN_WARNING_LINES = [
  `Warning: ${LAN_DISCLOSURE.heading}`,
  LAN_DISCLOSURE.details,
  `Configure Tailscale with ${LAN_DISCLOSURE.tailscaleCommand}.`,
];
