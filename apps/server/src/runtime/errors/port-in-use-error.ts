export class PortInUseError extends Error {
  override readonly name = 'PortInUseError';
  constructor(port: number, options?: ErrorOptions) {
    super(
      `Port ${port} is already in use by another program. ` +
        'Stop that program, or start Porcelain on another port with --port.',
      options,
    );
  }
}
