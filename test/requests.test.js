const assert = require('node:assert/strict');
const { test } = require('node:test');

const { toPhoneNumber } = require('../dist/nodes/WizMessage/operations.js');
const { run, sent, failed } = require('./helpers.js');

const TO = '+447700900123';
const message = (operation, fields) => ({ resource: 'message', operation, to: TO, ...fields });

test('phone numbers', () => {
	for (const given of [
		'+447700900123',
		'447700900123',
		'00447700900123',
		'+44 (7700) 900-123',
		447700900123,
	]) {
		assert.equal(toPhoneNumber(given), TO);
	}
	for (const wrong of ['', undefined, '07700900123', '+44', 'Riya', '+4477009001231234']) {
		assert.equal(toPhoneNumber(wrong), undefined);
	}
});

test('send text', async () => {
	const { requests, json, output } = await run(
		message('sendText', {
			to: '447700900123',
			text: 'Hello',
			additionalFields: { reference: 'order-1042' },
		}),
	);
	const [request] = requests;
	assert.equal(request.credential, 'wizMessageApi');
	assert.equal(request.method, 'POST');
	assert.equal(
		request.baseURL + request.url,
		'https://wizmessage.com/api/v1/external/messages/text',
	);
	assert.ok(request.timeout >= 65_000);
	assert.deepEqual(json(), { to: TO, message: 'Hello', reference: 'order-1042' });
	assert.deepEqual(output, [{ json: sent.body.data, pairedItem: { item: 0 } }]);
});

test('send template', async () => {
	const { requests, json } = await run(
		message('sendTemplate', {
			template: 'order_update',
			language: 'en',
			variables: {
				variable: [
					{ name: ' body_1 ', value: 'Riya' },
					{ name: 'body_2', value: 1042 },
				],
			},
			additionalFields: {
				headerLocation: { location: { latitude: 51.5, longitude: 0, name: 'Shop', address: '' } },
				headerFilename: '',
			},
		}),
	);
	assert.equal(requests[0].url, '/messages/template/send');
	assert.deepEqual(json(), {
		to: TO,
		template_name: 'order_update',
		language: 'en',
		variables: {
			body_1: 'Riya',
			body_2: 1042,
			header_location: { latitude: 51.5, longitude: 0, name: 'Shop' },
		},
	});
});

test('a template without variables still sends the empty object the API asks for', async () => {
	const { json } = await run(message('sendTemplate', { template: 'hello', language: 'en' }));
	assert.deepEqual(json().variables, {});
});

test('an empty template variable is refused before anything is sent', async () => {
	const input = message('sendTemplate', {
		template: 'a',
		language: 'en',
		variables: { variable: [{ name: 'body_1', value: '' }] },
	});
	await assert.rejects(run(input), /variable "body_1" is empty/);
});

test('send media by link and by media ID', async () => {
	const link = await run(
		message('sendMedia', {
			mediaType: 'image',
			mediaSource: 'link',
			link: 'https://example.com/a.png',
			additionalFields: { caption: 'Hi' },
		}),
	);
	assert.deepEqual(link.json(), {
		to: TO,
		type: 'image',
		link: 'https://example.com/a.png',
		caption: 'Hi',
	});

	const id = await run(
		message('sendMedia', {
			mediaType: 'audio',
			mediaSource: 'mediaId',
			mediaId: '100000000000003',
		}),
	);
	assert.deepEqual(id.json(), { to: TO, type: 'audio', media_id: '100000000000003' });
});

test('send media from input data uploads first', async () => {
	const file = {
		fileName: 'invoice.pdf',
		mimeType: 'application/pdf',
		content: Buffer.from('%PDF'),
	};
	const uploaded = {
		statusCode: 200,
		headers: {},
		body: { data: { media_id: '100', original_filename: 'invoice.pdf' } },
	};
	const { requests, json } = await run(
		message('sendMedia', {
			mediaType: 'document',
			mediaSource: 'binary',
			binaryPropertyName: 'data',
		}),
		{ file, answers: [uploaded, sent] },
	);
	assert.equal(requests[0].url, '/media/upload');
	assert.deepEqual([...requests[0].body.keys()], ['file']);
	assert.equal(await requests[0].body.get('file').text(), '%PDF');
	assert.deepEqual(json(1), { to: TO, type: 'document', media_id: '100', filename: 'invoice.pdf' });
});

test('send buttons', async () => {
	const { requests, json } = await run(
		message('sendButtons', {
			body: 'Confirm?',
			buttons: {
				button: [
					{ title: 'Yes', id: 'yes' },
					{ title: 'No', id: '' },
				],
			},
			additionalFields: { header: 'Visit', footer: 'Shop' },
		}),
	);
	assert.equal(requests[0].url, '/messages/interactive/button');
	assert.deepEqual(json(), {
		to: TO,
		header: { type: 'text', text: 'Visit' },
		body: 'Confirm?',
		footer: 'Shop',
		buttons: [
			{ id: 'yes', title: 'Yes' },
			{ id: 'No', title: 'No' },
		],
	});
});

test('send list', async () => {
	const { requests, json } = await run(
		message('sendList', {
			body: 'When?',
			listButton: 'Choose',
			sections: {
				section: [
					{
						title: 'Tomorrow',
						rows: {
							row: [
								{ title: '9:00', description: '', id: 'am' },
								{ title: '13:00', description: 'Ring' },
							],
						},
					},
				],
			},
		}),
	);
	assert.equal(requests[0].url, '/messages/interactive/list');
	assert.deepEqual(json(), {
		to: TO,
		body: 'When?',
		button: 'Choose',
		sections: [
			{
				title: 'Tomorrow',
				rows: [
					{ id: 'am', title: '9:00' },
					{ id: '13:00', title: '13:00', description: 'Ring' },
				],
			},
		],
	});
});

test('send contact card', async () => {
	const { requests, json } = await run(
		message('sendContact', {
			contactName: 'Riya Example',
			contactPhone: '+44 7700 900456',
			additionalFields: { company: 'Example Shop', email: 'riya@example.com' },
		}),
	);
	assert.equal(requests[0].url, '/messages/contacts');
	assert.deepEqual(json().contacts, [
		{
			name: { formatted_name: 'Riya Example', first_name: 'Riya Example' },
			phones: [{ phone: '+447700900456', type: 'WORK', wa_id: '447700900456' }],
			emails: [{ email: 'riya@example.com', type: 'WORK' }],
			org: { company: 'Example Shop' },
		},
	]);
});

test('send reaction', async () => {
	const { requests, json } = await run(
		message('sendReaction', { whatsappMessageId: 'wamid.EXAMPLE1', emoji: '👍' }),
	);
	assert.equal(requests[0].url, '/messages/reaction');
	assert.deepEqual(json(), { to: TO, message_id: 'wamid.EXAMPLE1', emoji: '👍' });
});

test('get message, simplified and raw', async () => {
	const data = {
		message_id: 'u',
		status: 'delivered',
		type: 'text',
		template_name: null,
		error: null,
	};
	const answers = [{ statusCode: 200, headers: {}, body: { data } }];
	const simple = await run(
		{ resource: 'message', operation: 'get', messageId: ' u/1 ', simplify: true },
		{ answers },
	);
	assert.equal(simple.requests[0].url, '/messages/u%2F1');
	assert.equal(simple.output[0].json.status, 'delivered');
	assert.equal('template_name' in simple.output[0].json, false);
	const raw = await run(
		{ resource: 'message', operation: 'get', messageId: 'u', simplify: false },
		{ answers },
	);
	assert.deepEqual(raw.output[0].json, data);
});

test('download puts the file in the chosen field', async () => {
	const answers = [
		{ statusCode: 200, headers: { 'content-type': 'image/png' }, body: Buffer.from([1, 2, 3]) },
	];
	const { output, requests } = await run(
		{
			resource: 'media',
			operation: 'download',
			mediaId: '100',
			outputField: 'photo',
			options: { fileName: 'a.png' },
		},
		{ answers },
	);
	assert.equal(requests[0].encoding, 'arraybuffer');
	assert.deepEqual(output[0].binary.photo, {
		content: Buffer.from([1, 2, 3]),
		fileName: 'a.png',
		mimeType: 'image/png',
	});
	assert.equal(output[0].json.mime_type, 'image/png');
});

test('lists follow the cursor and stop at the limit', async () => {
	const page = (names, after) => ({
		statusCode: 200,
		headers: {},
		body: {
			data: {
				contacts: names.map((name) => ({ name })),
				...(after && { paging: { cursors: { after } } }),
			},
		},
	});
	const answers = [page(['a', 'b'], 'next'), page(['c'])];
	const all = await run(
		{ resource: 'contact', operation: 'getAll', returnAll: true, filters: { source: 'chat' } },
		{ answers },
	);
	assert.deepEqual(
		all.output.map(({ json }) => json.name),
		['a', 'b', 'c'],
	);
	assert.deepEqual(
		all.requests.map(({ qs }) => qs),
		[
			{ source: 'chat', limit: 500 },
			{ source: 'chat', limit: 500, after: 'next' },
		],
	);

	const two = await run(
		{ resource: 'contact', operation: 'getAll', returnAll: false, limit: 2 },
		{ answers },
	);
	assert.equal(two.requests.length, 1);
	assert.equal(two.requests[0].qs.limit, 2);
});

test('an error shows the message and the code of the API', async () => {
	const answers = [failed(422, { code: 'MESSAGE_SEND_FAILED', message: 'The window is closed' })];
	await assert.rejects(run(message('sendText', { text: 'Hi' }), { answers }), (error) => {
		assert.equal(error.name, 'NodeApiError');
		assert.equal(error.message, 'The window is closed');
		assert.equal(error.httpCode, '422');
		assert.match(error.description, /MESSAGE_SEND_FAILED.*req-1/);
		assert.equal(error.context.itemIndex, 0);
		return true;
	});
});

test('an error of a download is read from its bytes, and one without JSON still says something', async () => {
	const input = { resource: 'media', operation: 'download', mediaId: '100', outputField: 'data' };
	const body = Buffer.from(
		JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Unknown file' } }),
	);
	await assert.rejects(
		run(input, { answers: [{ statusCode: 404, headers: {}, body }] }),
		/Unknown file/,
	);
	await assert.rejects(
		run(input, { answers: [{ statusCode: 502, headers: {}, body: Buffer.from('<html>') }] }),
		/HTTP status 502/,
	);
});

test('a send without an answer warns that it may have arrived', async () => {
	await assert.rejects(
		run(message('sendText', { text: 'Hi' }), { answers: [new Error('timeout')] }),
		(error) => {
			assert.match(error.description, /may have been sent/);
			return true;
		},
	);
});

test('with Continue On Fail the other items are still sent', async () => {
	const { output } = await run(
		[message('sendText', { to: '07700', text: 'a' }), message('sendText', { text: 'b' })],
		{
			continueOnFail: true,
		},
	);
	assert.match(output[0].json.error, /not a full phone number/);
	assert.deepEqual(output[1], { json: sent.body.data, pairedItem: { item: 1 } });
});
