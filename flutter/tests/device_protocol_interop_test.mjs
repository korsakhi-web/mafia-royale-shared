import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign as signDer, webcrypto } from 'node:crypto';

function derToP1363(der) {
  let i = 0;
  assert.equal(der[i++], 0x30, 'ECDSA signature must be a DER sequence');
  let seqLength = der[i++];
  if ((seqLength & 0x80) !== 0) {
    const n = seqLength & 0x7f;
    assert.ok(n > 0 && n <= 2);
    seqLength = 0;
    for (let j = 0; j < n; j++) seqLength = (seqLength << 8) | der[i++];
  }
  assert.equal(i + seqLength, der.length);
  function readInteger() {
    assert.equal(der[i++], 0x02);
    const length = der[i++];
    assert.ok(length > 0 && i + length <= der.length);
    let value = der.subarray(i, i + length);
    i += length;
    while (value.length > 32 && value[0] === 0) value = value.subarray(1);
    assert.ok(value.length <= 32);
    return Buffer.concat([Buffer.alloc(32 - value.length), value]);
  }
  const r = readInteger();
  const s = readInteger();
  assert.equal(i, der.length);
  return Buffer.concat([r, s]);
}

const canonical = JSON.stringify([
  'mafia-royale-device-registration-v1',
  'a1b2c3d4-1234-4234-8234-123456789abc',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  '0123456789abcdef',
  'android',
  'a'.repeat(48),
  'player@example.com',
  'mafiaking7',
  'سعید "King"',
  'victor_black',
]);
assert.equal(JSON.parse(canonical)[0], 'mafia-royale-device-registration-v1');
assert.equal(JSON.parse(canonical).length, 10);

const nonceBytes = webcrypto.getRandomValues(new Uint8Array(32));
const nonce = Buffer.from(nonceBytes).toString('base64url');
assert.match(nonce, /^[A-Za-z0-9_-]{43}$/);
assert.equal(Buffer.from(nonce, 'base64url').length, 32);
assert.equal(createHash('sha256').update(Buffer.from(nonce, 'base64url')).digest('hex').length, 64);

const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const spki = publicKey.export({ type: 'spki', format: 'der' });
const rawPublicKey = spki.subarray(spki.length - 65);
assert.equal(rawPublicKey.length, 65);
assert.equal(rawPublicKey[0], 0x04);

const derSignature = signDer('sha256', Buffer.from(canonical, 'utf8'), privateKey);
const p1363Signature = derToP1363(derSignature);
assert.equal(p1363Signature.length, 64);
const imported = await webcrypto.subtle.importKey(
  'raw', rawPublicKey, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'],
);
assert.equal(await webcrypto.subtle.verify(
  { name: 'ECDSA', hash: 'SHA-256' }, imported, p1363Signature, Buffer.from(canonical, 'utf8'),
), true);
assert.equal(await webcrypto.subtle.verify(
  { name: 'ECDSA', hash: 'SHA-256' }, imported, p1363Signature, Buffer.from(`${canonical}x`, 'utf8'),
), false);

console.log('DEVICE PROTOCOL INTEROP: PASS');
console.log('PASS: canonical message field count/order');
console.log('PASS: 32-byte nonce Base64URL format and SHA-256 digest');
console.log('PASS: raw P-256 public key is 65-byte X9.63 uncompressed point');
console.log('PASS: DER ECDSA signature converts to 64-byte P1363');
console.log('PASS: WebCrypto verifies signature and rejects tampered message');
