const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');
const { test } = require('node:test');

const { WizMessageTrigger } = require('../dist/nodes/WizMessageTrigger/WizMessageTrigger.node.js');

const SECRET = 'whsec_EXAMPLE';
const received = {
	version: 1,
	event: 'message.received',
	data: { message_id: 'wamid.EXAMPLE1', from: '447700900123' },
};

async function post(
	body,
	{ events = ['message.received'], mode = 'webhook', memory = {}, headers, secret = SECRET } = {},
) {
	const rawBody = Buffer.from(JSON.stringify(body));
	const timestamp = String(Math.floor(Date.now() / 1000));
	const signature = createHmac('sha256', SECRET).update(`${timestamp}.${rawBody}`).digest('hex');
	const answer = {};
	const result = await new WizMessageTrigger().webhook.call({
		getHeaderData: () =>
			headers ?? { 'x-webhook-timestamp': timestamp, 'x-webhook-signature': signature },
		getCredentials: async () => ({ webhookSecret: secret }),
		getRequestObject: () => ({ rawBody }),
		getResponseObject: () => ({
			status(code) {
				answer.status = code;
				return { send: (text) => (answer.text = text) };
			},
		}),
		getBodyData: () => body,
		getMode: () => mode,
		getNodeParameter: () => events,
		getWorkflowStaticData: () => memory,
		helpers: { returnJsonArray: (json) => [{ json }] },
	});
	return { result, answer };
}

test('a signed event starts the workflow', async () => {
	const { result } = await post(received);
	assert.deepEqual(result, { workflowData: [[{ json: received }]] });
});

test('a wrong or missing signature gets 401 and starts nothing', async () => {
	for (const options of [{ secret: 'whsec_OTHER' }, { secret: '' }, { headers: {} }]) {
		const { result, answer } = await post(received, options);
		assert.equal(answer.status, 401);
		assert.deepEqual(result, { noWebhookResponse: true });
	}
});

test('the other payload format is named in the answer', async () => {
	const { answer } = await post(received, { headers: { 'x-hub-signature-256': 'sha256=0' } });
	assert.match(answer.text, /WizMessage \(v1\)/);
});

test('an event that was not chosen is answered but ignored', async () => {
	const { result } = await post(received, { events: ['message.read'] });
	assert.equal(result.workflowData, undefined);
});

test('the same event starts the workflow once, another event of that message again', async () => {
	const memory = {};
	const options = { memory, events: ['message.delivered', 'message.read'] };
	const delivered = { ...received, event: 'message.delivered' };
	assert.ok((await post(delivered, options)).result.workflowData);
	assert.equal((await post(delivered, options)).result.workflowData, undefined);
	assert.ok((await post({ ...received, event: 'message.read' }, options)).result.workflowData);
});

test('the memory stays small', async () => {
	const memory = { seen: Array.from({ length: 200 }, (_, n) => `message.received:${n}`) };
	await post(received, { memory });
	assert.equal(memory.seen.length, 200);
	assert.equal(memory.seen.at(-1), 'message.received:wamid.EXAMPLE1');
});

test('the test event passes only while n8n listens for one', async () => {
	const body = { version: 1, event: 'webhook.test', data: { test: true } };
	assert.ok((await post(body, { mode: 'manual' })).result.workflowData);
	assert.equal((await post(body)).result.workflowData, undefined);
});

test('a trigger without a webhook secret cannot be switched on', async () => {
	const { checkExists } = new WizMessageTrigger().webhookMethods.default;
	const context = (webhookSecret) => ({
		getCredentials: async () => ({ webhookSecret }),
		getNode: () => ({ name: 'Trigger' }),
	});
	await assert.rejects(checkExists.call(context('')), /no webhook secret/);
	assert.equal(await checkExists.call(context(SECRET)), true);
});
