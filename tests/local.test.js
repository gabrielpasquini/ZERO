import test from 'node:test';
import assert from 'node:assert/strict';
import { guesses, pack, unpack } from '../js/local.js';

const print = Array.from({ length: 32 }, (_, i) => (i * 7 + 3).toString(16).padStart(2, '0').slice(-2).toUpperCase()).join(':');
const sdp = (candidates) => ['v=0', 'a=ice-ufrag:aB/+', 'a=ice-pwd:' + 'x+/9'.repeat(6), 'a=fingerprint:sha-256 ' + print, ...candidates].join('\r\n');

test('l\'invito passa dal QR senza perdere nulla, con gli indirizzi locali per primi', () => {
  const text = pack(sdp([
    'a=candidate:1 1 udp 2122260223 fe80::1 5000 typ host',
    'a=candidate:2 1 udp 2122260222 2a02::7 5001 typ host',
    'a=candidate:3 1 udp 2122260221 3c1d-9a.local 5002 typ host generation 0',
    'a=candidate:4 1 tcp 1518280447 192.168.1.5 9 typ host tcptype active',
    'a=candidate:5 1 udp 2122260220 192.168.1.5 5003 typ host',
  ]), { code: 'BCDF', id: 'a1b' });
  for (const seen of [text, 'https://example.com/ZERO/#' + text]) {
    const got = unpack(seen);
    assert.deepEqual([got.code, got.id, got.ufrag, got.pwd, got.print], ['BCDF', 'a1b', 'aB/+', 'x+/9'.repeat(6), print]);
    assert.deepEqual(got.spots.map((s) => s.ip), ['192.168.1.5', '3c1d-9a.local', '2a02::7']);
  }
  assert.ok(text.length < 260);
});

test('codici estranei o senza rete rifiutati', () => {
  for (const x of ['', 'https://example.com', '~BCDF~a~b', '~BCDF~a1b~abcd~' + 'x'.repeat(24) + '~' + 'A'.repeat(43) + '~1.1.1.1\r\na=evil']) assert.equal(unpack(x), null);
  assert.throws(() => pack(sdp([]), { code: 'BCDF', id: 'a' }), (e) => e.type === 'no-network');
});

test('con l\'hotspot di un iPhone si provano anche gli indirizzi che non dice', () => {
  const spots = [{ ip: '10.195.144.160', port: '5000' }, { ip: '2a02::7', port: '5001' }];
  assert.deepEqual(guesses('offer', spots), [{ ip: '172.20.10.1', port: '5000' }]);
  assert.deepEqual(guesses('answer', spots).map((s) => s.ip).filter((_, i) => i % 12 === 0), ['172.20.10.2', '172.20.10.14']);
  assert.deepEqual(guesses('answer', [{ ip: '172.20.10.3', port: '1' }]), []);
});
