const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');
const { test } = require('node:test');

const { WizMessageApi } = require('../dist/credentials/WizMessageApi.credentials.js');
const {
	isWebhookSignatureValid,
	signedText,
	signRequest,
} = require('../dist/nodes/shared/signature.js');

// The check values printed on https://wizmessage.com/developers
const TIMESTAMP = '1764064800';
const BODY = '{"to":"+447700900123","message":"Hello"}';
const WEBHOOK_BODY = '{"version":1,"event":"webhook.test"}';
const WEBHOOK_SIGNATURE = '0485b795475d6a75d675f9844162e8152de5039609dcb2cbb45e46e404c091c8';

const check = (changes = {}) => {
	const v = {
		secret: 'whsec_EXAMPLE',
		timestamp: TIMESTAMP,
		signature: WEBHOOK_SIGNATURE,
		body: WEBHOOK_BODY,
		now: 1764064800,
		...changes,
	};
	return isWebhookSignatureValid(v.secret, v.timestamp, v.signature, Buffer.from(v.body), v.now);
};

test('request signatures equal the documented check values', () => {
	assert.equal(
		signRequest('sk_live_EXAMPLE', TIMESTAMP, BODY),
		'73d39ae5d146e7c86f32234c179111106d4e622ed4fcd40c377bef36cc159c3c',
	);
	assert.equal(
		signRequest('sk_live_EXAMPLE', TIMESTAMP, ''),
		'7d529df740b2f980a30fa519cd7e2ebc34a602d1274474c885355d80a2c9afa7',
	);
});

test('only JSON is part of the signed text', () => {
	const form = new FormData();
	form.append('file', new Blob(['x']), 'x.txt');
	assert.equal(signedText(BODY), BODY);
	assert.equal(signedText({ a: 1 }), '{"a":1}');
	for (const empty of [undefined, null, {}, form, Buffer.from('x')])
		assert.equal(signedText(empty), '');
});

test('a webhook with the documented signature is accepted', () => {
	assert.equal(check(), true);
	assert.equal(check({ now: 1764064800 + 299 }), true);
});

test('a changed, old, unsigned or wrongly signed webhook is refused', () => {
	assert.equal(check({ body: WEBHOOK_BODY + ' ' }), false);
	assert.equal(check({ secret: 'whsec_OTHER' }), false);
	assert.equal(check({ now: 1764064800 + 301 }), false);
	assert.equal(check({ now: 1764064800 - 301 }), false);
	assert.equal(check({ timestamp: '1764064801' }), false);
	assert.equal(check({ timestamp: undefined }), false);
	assert.equal(check({ timestamp: 'soon' }), false);
	assert.equal(check({ signature: undefined }), false);
	assert.equal(check({ signature: 'abc' }), false);
	assert.equal(check({ signature: 'z'.repeat(64) }), false);
});

test('without a webhook secret nothing is accepted', () => {
	const signature = createHmac('sha256', '').update(`${TIMESTAMP}.${WEBHOOK_BODY}`).digest('hex');
	assert.equal(check({ secret: '', signature }), false);
});

test('the credential signs a request when it has a secret', async () => {
	const { authenticate } = new WizMessageApi();
	const options = {
		url: '/messages/text',
		headers: { 'Content-Type': 'application/json' },
		body: BODY,
	};
	const { headers } = await authenticate(
		{ apiKey: ' pk_live_EXAMPLE ', apiSecret: 'sk_live_EXAMPLE' },
		options,
	);
	assert.equal(headers['X-API-Key'], 'pk_live_EXAMPLE');
	assert.equal(headers['Content-Type'], 'application/json');
	assert.ok(Math.abs(Number(headers['X-Timestamp']) - Date.now() / 1000) < 5);
	assert.equal(
		headers['X-API-Signature'],
		signRequest('sk_live_EXAMPLE', headers['X-Timestamp'], BODY),
	);

	const unsigned = await authenticate({ apiKey: 'pk_live_EXAMPLE', apiSecret: '' }, options);
	assert.deepEqual(Object.keys(unsigned.headers), ['Content-Type', 'X-API-Key']);
});
