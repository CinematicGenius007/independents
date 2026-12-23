/** A passkey made of plain code: enough of an authenticator to sign in with. */
type B = Uint8Array<ArrayBuffer>
const enc = new TextEncoder()
export const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const cat = (...p: Uint8Array[]): B => { const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of p) { o.set(x, i); i += x.length } return o }
const sha = async (b: B) => new Uint8Array(await crypto.subtle.digest('SHA-256', b))
const u16 = (n: number) => new Uint8Array([n >> 8, n & 255])
/** CBOR for the few things an attestation holds. */
const head = (major: number, n: number) => (n < 24 ? new Uint8Array([(major << 5) | n]) : n < 256 ? new Uint8Array([(major << 5) | 24, n]) : cat(new Uint8Array([(major << 5) | 25]), u16(n)))
const bytes = (b: Uint8Array) => cat(head(2, b.length), b)
const text = (s: string) => cat(head(3, s.length), enc.encode(s))
const int = (n: number) => (n < 0 ? head(1, -n - 1) : head(0, n))
const der = (raw: Uint8Array) => {
  const part = (x: Uint8Array) => { let i = 0; while (i < 31 && !x[i]) i++; const v = x[i] & 128 ? cat(new Uint8Array(1), x.subarray(i)) : x.subarray(i); return cat(new Uint8Array([2, v.length]), v) }
  const body = cat(part(raw.subarray(0, 32)), part(raw.subarray(32)))
  return cat(new Uint8Array([48, body.length]), body)
}

export class Passkey {
  readonly raw = crypto.getRandomValues(new Uint8Array(16))
  readonly id = b64(this.raw)
  private pair!: CryptoKeyPair
  /** User verified and present. Tests clear the first one to act as a device without a lock. */
  flags = 0x05
  constructor(readonly origin: string, readonly rp = 'cinematicgenius007.com') {}
  private client = (type: string, challenge: string) => enc.encode(JSON.stringify({ type, challenge, origin: this.origin, crossOrigin: false }))
  async make(challenge: string) {
    this.pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair
    const pub = new Uint8Array((await crypto.subtle.exportKey('raw', this.pair.publicKey)) as ArrayBuffer)
    const cose = cat(head(5, 5), int(1), int(2), int(3), int(-7), int(-1), int(1), int(-2), bytes(pub.subarray(1, 33)), int(-3), bytes(pub.subarray(33)))
    const auth = cat(await sha(enc.encode(this.rp)), new Uint8Array([this.flags | 0x40, 0, 0, 0, 0]), new Uint8Array(16), u16(16), this.raw, cose)
    const attestation = cat(head(5, 3), text('fmt'), text('none'), text('attStmt'), head(5, 0), text('authData'), bytes(auth))
    return { id: this.id, rawId: this.id, type: 'public-key', clientExtensionResults: {}, response: { clientDataJSON: b64(this.client('webauthn.create', challenge)), attestationObject: b64(attestation), transports: ['internal'] } }
  }
  async sign(challenge: string) {
    const client = this.client('webauthn.get', challenge)
    const auth = cat(await sha(enc.encode(this.rp)), new Uint8Array([this.flags, 0, 0, 0, 0]))
    const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, this.pair.privateKey, cat(auth, await sha(client))))
    return { id: this.id, rawId: this.id, type: 'public-key', clientExtensionResults: {}, response: { clientDataJSON: b64(client), authenticatorData: b64(auth), signature: b64(der(sig)) } }
  }
}
