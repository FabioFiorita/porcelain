import { Context, Deferred, Layer } from 'effect';

export class ManagedLanStartup extends Context.Service<
  ManagedLanStartup,
  Deferred.Deferred<boolean>
>()('@porcelain/server/ManagedLanStartup') {
  static readonly layer = Layer.effect(this, Deferred.make<boolean>());
}
