import type { PairingReach } from '../../src/models/pairing.ts';
import type { PairingReachReader } from '../../src/ports/pairing.ts';

export class FixedPairingReachReader implements PairingReachReader {
  private readonly reach: PairingReach;

  constructor(reach: PairingReach) {
    this.reach = reach;
  }

  current(): PairingReach {
    return this.reach;
  }
}
