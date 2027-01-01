import {
	NodeOperationError,
	type IBinaryKeyData,
	type IDataObject,
	type IExecuteFunctions,
	type INodeExecutionData,
} from 'n8n-workflow';

import { getJson, getList, postJson, wizMessageRequest } from '../shared/transport';

type Result = IDataObject | IDataObject[] | { json: IDataObject; binary: IBinaryKeyData };
type Operation = (this: IExecuteFunctions, i: number) => Promise<Result>;

/** Drops empty fields: the API reads an empty text as a missing value and refuses it. */
function compact(fields: IDataObject): IDataObject {
	return Object.fromEntries(
		Object.entries(fields).filter(
			([, value]) => value !== undefined && value !== null && value !== '',
		),
	);
}

/** `+447700900123`, from the same number with spaces, with 00, or in digits only as webhooks give it. */
export function toPhoneNumber(value: unknown): string | undefined {
	const number = String(value ?? '')
		.replace(/[\s().-]/g, '')
		.replace(/^00/, '+')
		.replace(/^(?=\d)/, '+');
	return /^\+[1-9]\d{8,14}$/.test(number) ? number : undefined;
}

function phoneParameter(this: IExecuteFunctions, name: string, i: number): string {
	const value = this.getNodeParameter(name, i);
	const number = toPhoneNumber(value);
	if (!number) {
		throw new NodeOperationError(this.getNode(), `"${String(value)}" is not a full phone number`, {
			itemIndex: i,
			description: 'Use the number with its country code, for example +447700900123.',
		});
	}
	return number;
}

const text = (context: IExecuteFunctions, name: string, i: number) =>
	String(context.getNodeParameter(name, i) ?? '');

const collection = (context: IExecuteFunctions, name: string, i: number) =>
	context.getNodeParameter(name, i, {}) as IDataObject;

/** Posts a message to the recipient, with the reference if there is one. */
async function send(this: IExecuteFunctions, path: string, i: number, body: IDataObject) {
	const { reference } = collection(this, 'additionalFields', i);
	return await postJson.call(
		this,
		`/messages/${path}`,
		{ to: phoneParameter.call(this, 'to', i), ...compact({ ...body, reference }) },
		i,
	);
}

async function upload(this: IExecuteFunctions, i: number): Promise<IDataObject> {
	const field = text(this, 'binaryPropertyName', i);
	const { fileName, mimeType } = this.helpers.assertBinaryData(i, field);
	const file = await this.helpers.getBinaryDataBuffer(i, field);

	// Only the file, no text fields: the signature of an upload does not cover the file.
	const form = new FormData();
	form.append('file', new Blob([new Uint8Array(file)], { type: mimeType }), fileName ?? 'file');
	const response = await wizMessageRequest.call(
		this,
		{ method: 'POST', url: '/media/upload', body: form as never },
		i,
	);
	return (response.body as IDataObject).data as IDataObject;
}

const sendTemplate: Operation = async function (i) {
	const { headerFilename, headerLocation } = collection(this, 'additionalFields', i);
	const entries = (collection(this, 'variables', i).variable ?? []) as Array<{
		name: string;
		value: unknown;
	}>;

	const variables: IDataObject = {};
	for (const { name, value } of entries) {
		if (value === undefined || value === null || value === '') {
			throw new NodeOperationError(this.getNode(), `The template variable "${name}" is empty`, {
				itemIndex: i,
				description: 'WhatsApp needs a value for every variable of a template.',
			});
		}
		variables[name.trim()] = value as IDataObject;
	}
	const location = (headerLocation as IDataObject | undefined)?.location as IDataObject | undefined;
	if (location) variables.header_location = compact(location);

	return await send.call(this, 'template/send', i, {
		template_name: this.getNodeParameter('template', i, '', { extractValue: true }) as string,
		language: text(this, 'language', i),
		variables,
		header_filename: headerFilename,
	});
};

const sendMedia: Operation = async function (i) {
	const type = text(this, 'mediaType', i);
	const source = text(this, 'mediaSource', i);
	const { caption, filename } = collection(this, 'additionalFields', i);
	// Before the upload, so that a wrong number does not cost one.
	phoneParameter.call(this, 'to', i);

	const file: IDataObject = {};
	if (source === 'link') file.link = text(this, 'link', i);
	if (source === 'mediaId') file.media_id = text(this, 'mediaId', i);
	if (source === 'binary') {
		const uploaded = await upload.call(this, i);
		file.media_id = uploaded.media_id;
		if (type === 'document') file.filename = uploaded.original_filename;
	}
	return await send.call(this, 'media', i, { type, ...file, caption, ...compact({ filename }) });
};

const sendButtons: Operation = async function (i) {
	const { header, footer } = collection(this, 'additionalFields', i);
	const buttons = (collection(this, 'buttons', i).button ?? []) as IDataObject[];
	return await send.call(this, 'interactive/button', i, {
		header: header ? { type: 'text', text: header } : undefined,
		body: text(this, 'body', i),
		footer,
		buttons: buttons.map(({ id, title }) => ({ id: id || title, title })),
	});
};

const sendList: Operation = async function (i) {
	const { header, footer } = collection(this, 'additionalFields', i);
	const sections = (collection(this, 'sections', i).section ?? []) as IDataObject[];
	return await send.call(this, 'interactive/list', i, {
		header,
		body: text(this, 'body', i),
		footer,
		button: text(this, 'listButton', i),
		sections: sections.map(({ title, rows }) => ({
			...compact({ title }),
			rows: (((rows as IDataObject)?.row ?? []) as IDataObject[]).map((row) =>
				compact({ id: row.id || row.title, title: row.title, description: row.description }),
			),
		})),
	});
};

const sendContact: Operation = async function (i) {
	const { company, email, jobTitle } = collection(this, 'additionalFields', i);
	const phone = phoneParameter.call(this, 'contactPhone', i);
	const name = text(this, 'contactName', i);
	const org = compact({ company, title: jobTitle });
	return await send.call(this, 'contacts', i, {
		contacts: [
			{
				// WhatsApp refuses a card that has only the formatted name (error 131009).
				name: { formatted_name: name, first_name: name },
				// With wa_id the card has a button to write to the person.
				phones: [{ phone, type: 'WORK', wa_id: phone.slice(1) }],
				...(email ? { emails: [{ email, type: 'WORK' }] } : {}),
				...(Object.keys(org).length > 0 ? { org } : {}),
			},
		],
	});
};

const getMessage: Operation = async function (i) {
	const id = encodeURIComponent(text(this, 'messageId', i).trim());
	const message = await getJson.call(this, `/messages/${id}`, {}, i);
	if (!this.getNodeParameter('simplify', i)) return message;
	return {
		message_id: message.message_id,
		status: message.status,
		recipient: message.recipient,
		reference: message.reference,
		sent_at: message.sent_at,
		delivered_at: message.delivered_at,
		read_at: message.read_at,
		error: message.error,
		whatsapp_message_id: message.whatsapp_message_id,
	};
};

const download: Operation = async function (i) {
	const mediaId = text(this, 'mediaId', i).trim();
	const response = await wizMessageRequest.call(
		this,
		{ method: 'GET', url: `/media/${encodeURIComponent(mediaId)}`, encoding: 'arraybuffer' },
		i,
	);
	const { fileName } = collection(this, 'options', i);
	const file = await this.helpers.prepareBinaryData(
		Buffer.from(response.body as unknown as Buffer),
		String(fileName || mediaId),
		response.headers['content-type'] as string | undefined,
	);
	return {
		json: { media_id: mediaId, file_name: file.fileName, mime_type: file.mimeType },
		binary: { [text(this, 'outputField', i)]: file },
	};
};

const list = (resource: 'contacts' | 'templates'): Operation =>
	async function (i) {
		const limit = this.getNodeParameter('returnAll', i)
			? Infinity
			: (this.getNodeParameter('limit', i) as number);
		const filters = resource === 'contacts' ? collection(this, 'filters', i) : {};
		return await getList.call(this, resource, limit, filters, i);
	};

const operations: Record<string, Operation> = {
	'message:get': getMessage,
	'message:sendButtons': sendButtons,
	'message:sendContact': sendContact,
	'message:sendList': sendList,
	'message:sendMedia': sendMedia,
	'message:sendReaction': async function (i) {
		return await send.call(this, 'reaction', i, {
			message_id: text(this, 'whatsappMessageId', i),
			emoji: text(this, 'emoji', i),
		});
	},
	'message:sendTemplate': sendTemplate,
	'message:sendText': async function (i) {
		return await send.call(this, 'text', i, { message: text(this, 'text', i) });
	},
	'media:download': download,
	'media:upload': upload,
	'template:get': async function (i) {
		const name = this.getNodeParameter('template', i, '', { extractValue: true }) as string;
		return await getJson.call(this, `/templates/${encodeURIComponent(name)}`, {}, i);
	},
	'template:getAll': list('templates'),
	'contact:getAll': list('contacts'),
};

export async function runOperation(
	this: IExecuteFunctions,
	i: number,
): Promise<INodeExecutionData[]> {
	const name = `${text(this, 'resource', i)}:${text(this, 'operation', i)}`;
	const operation = operations[name];
	if (!operation) {
		throw new NodeOperationError(this.getNode(), `Unknown operation ${name}`, { itemIndex: i });
	}
	const result = await operation.call(this, i);
	const pairedItem = { item: i };
	if (Array.isArray(result)) return result.map((json) => ({ json, pairedItem }));
	if ('binary' in result && 'json' in result) {
		return [{ ...(result as INodeExecutionData), pairedItem }];
	}
	return [{ json: result as IDataObject, pairedItem }];
}
