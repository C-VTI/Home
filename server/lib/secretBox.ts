// Verschlüsselt fremde Zugangsdaten (z. B. OAuth-Tokens) mit AES-256-GCM, bevor sie in D1 landen.

const encoder = new TextEncoder();

const importKey = (key: string) =>
  crypto.subtle.importKey(
    "raw",
    Uint8Array.from(atob(key), (c) => c.charCodeAt(0)),
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );

/** key: 32 Byte als Base64. context (z. B. die Benutzer-ID) muss beim Entschlüsseln gleich sein. */
export async function seal(key: string, context: string, value: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(context) },
    await importKey(key),
    encoder.encode(value),
  );
  return btoa(String.fromCharCode(...iv, ...new Uint8Array(data)));
}

export async function open(key: string, context: string, sealed: string) {
  const bytes = Uint8Array.from(atob(sealed), (c) => c.charCodeAt(0));
  const data = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: bytes.slice(0, 12), additionalData: encoder.encode(context) },
    await importKey(key),
    bytes.slice(12),
  );
  return new TextDecoder().decode(data);
}
