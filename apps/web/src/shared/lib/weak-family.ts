export function weakFamily<Owner extends object, Value>(
  make: (owner: Owner) => Value,
) {
  const values = new WeakMap<Owner, Value>();
  return (owner: Owner) => {
    const known = values.get(owner);
    if (known !== undefined) return known;
    const value = make(owner);
    values.set(owner, value);
    return value;
  };
}
