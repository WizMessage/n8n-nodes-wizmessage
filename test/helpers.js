// Runs the built node against a stand-in for n8n. Nothing leaves this machine.
const { WizMessage } = require('../dist/nodes/WizMessage/WizMessage.node.js');

const node = {
	id: '1',
	name: 'WizMessage',
	type: 'wizMessage',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

const sent = {
	statusCode: 200,
	headers: {},
	body: {
		success: true,
		data: { message_id: 'uuid-1', whatsapp_message_id: 'wamid.EXAMPLE1', status: 'sent' },
	},
};

async function run(items, { answers = [sent], continueOnFail = false, file } = {}) {
	const requests = [];
	const queue = [...answers];
	const list = Array.isArray(items) ? items : [items];
	const context = {
		getInputData: () => list.map(() => ({ json: {} })),
		getNode: () => node,
		continueOnFail: () => continueOnFail,
		getNodeParameter: (name, i, fallback) => list[i][name] ?? fallback,
		helpers: {
			assertBinaryData: () => file,
			getBinaryDataBuffer: async () => file.content,
			prepareBinaryData: async (content, fileName, mimeType) => ({ content, fileName, mimeType }),
			async httpRequestWithAuthentication(credential, options) {
				requests.push({ credential, ...options });
				const answer = queue.length > 1 ? queue.shift() : queue[0];
				if (answer instanceof Error) throw answer;
				return answer;
			},
		},
	};
	const [output] = await new WizMessage().execute.call(context);
	return { output, requests, json: (n = 0) => JSON.parse(requests[n].body) };
}

const failed = (statusCode, error, headers = {}) => ({
	statusCode,
	headers,
	body: { success: false, error, meta: { request_id: 'req-1' } },
});

module.exports = { run, sent, failed };
