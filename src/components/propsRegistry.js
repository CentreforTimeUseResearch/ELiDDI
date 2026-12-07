// Lets a parent component pass complex values (objects, arrays, callback
// functions) down to a child that's about to be rendered into an HTML
// template string, which can otherwise only carry primitive attribute
// values. The parent calls setProps(...) while building its template and
// embeds the returned key="..." attribute; the child looks itself up via
// getProps(key) once connected (see TinyBase.connectedCallback).
//
// Ownership: the component that allocates a key owns it, and is the only
// thing that frees it. TinyBase releases everything a component allocated
// when it renders again (the old markup is being replaced) and when it
// disconnects. A child never deletes the key it was given, so:
//   - markup built but never mounted is still freed, by its owner
//   - a child that is disconnected and reconnected (a DOM move) keeps its
//     props: it resolves them once, on first connect, and holds on to them
//   - a child must not rely on getProps(key) after its owner has
//     re-rendered or disconnected - by then the key no longer resolves

// key -> { owner, props }
const registry = new Map();

// crypto.randomUUID() only exists in secure contexts (HTTPS or localhost), so
// it is missing when the diary is served over plain HTTP - a study on an
// intranet, or the dev server opened from another device by its LAN address.
// getRandomValues() is available everywhere, so build a v4 UUID from it then.
function newKey() {
  if (typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // RFC 4122 variant
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function getProps(key) {
  return registry.get(key)?.props;
}

// `owner` is the component instance whose functions in newProps get bound
// to it, so a callback runs with the right `this` no matter who ends up
// invoking it (e.g. a grandchild component holding the reference).
// newProps is left untouched; the registry stores a bound copy.
export function setProps(owner, newProps, returnKey = false) {
  if (newProps === null || typeof newProps !== 'object' || Array.isArray(newProps)) {
    throw new TypeError('setProps expects a plain object of { key: value } props');
  }

  const props = Object.fromEntries(
    Object.entries(newProps).map(([name, value]) => [
      name,
      typeof value === 'function' ? value.bind(owner) : value,
    ])
  );

  const key = newKey();
  registry.set(key, { owner, props });

  return returnKey ? key : `key="${key}"`;
}

export function releaseAllOwnedBy(owner) {
  registry.forEach((entry, key) => {
    if (entry.owner === owner) {
      registry.delete(key);
    }
  });
}

// how many keys are currently allocated - for tests and leak checks
export function countProps() {
  return registry.size;
}
