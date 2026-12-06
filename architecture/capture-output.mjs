export async function captureOutput(work) {
  const captured = { stdout: '', stderr: '' };
  const streams = [
    { stream: process.stdout, key: 'stdout' },
    { stream: process.stderr, key: 'stderr' },
  ].map((entry) => ({
    ...entry,
    descriptor: Object.getOwnPropertyDescriptor(entry.stream, 'write'),
  }));
  for (const { stream, key } of streams)
    stream.write = (text) => {
      captured[key] += text;
      return true;
    };
  try {
    const value = await work();
    return { ...captured, value };
  } catch (error) {
    return { ...captured, error };
  } finally {
    for (const { stream, descriptor } of streams)
      if (descriptor) Object.defineProperty(stream, 'write', descriptor);
      else Reflect.deleteProperty(stream, 'write');
  }
}
