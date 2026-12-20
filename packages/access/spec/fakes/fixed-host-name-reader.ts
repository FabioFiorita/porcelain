import type { HostNameReader } from '../../src/ports/environment.ts';

export class FixedHostNameReader implements HostNameReader {
  private readonly name: string;

  constructor(name: string) {
    this.name = name;
  }

  hostName(): string {
    return this.name;
  }
}
