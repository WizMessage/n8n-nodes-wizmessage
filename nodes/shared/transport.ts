import {
	NodeApiError,
	type IDataObject,
	type IExecuteFunctions,
	type IHttpRequestOptions,
	type ILoadOptionsFunctions,
	type IN8nHttpFullResponse,
	type JsonObject,
} from 'n8n-workflow';

const BASE_URL = 'https://wizmessage.com/api/v1/external';

/** A send can wait about 30 seconds for its turn and as long again for WhatsApp. */
const TIMEOUT_MS = 70_000;

const HINTS: Record<string, string> = {
	INVALID_SIGNATURE: 'Check the API secret (sk_live_...) in the credential.',
	TIMESTAMP_EXPIRED: 'The clock of your n8n server is more than 5 minutes off.',
	RATE_LIMIT_EXCEEDED: 'Wait a minute, then try again.',
	DAILY_LIMIT_EXCEEDED: 'You can raise the daily limit of the key in API Management.',
	SUBSCRIPTION_REQUIRED: 'The API needs an active Wiz Bot or Wiz Pro plan.',
};

interface ApiErrorBody {
	error?: { code?: string | number; message?: string };
	meta?: { request_id?: string };
}

function parseJson(body: unknown): unknown {
	const text =
		Buffer.isBuffer(body) || body instanceof ArrayBuffer
			? Buffer.from(body as Buffer).toString()
			: body;
	if (typeof text !== 'string') return text;
	try {
		return JSON.parse(text);
	} catch {
		return undefined;
	}
}

/** Message and description for an answer that is not 2xx, from the error body of the API. */
export function describeError(status: number, body: unknown) {
	const { error, meta } = (parseJson(body) ?? {}) as ApiErrorBody;
	const code = error?.code === undefined ? undefined : String(error.code);
	const parts = [
		code ? HINTS[code] : undefined,
		code ? `Error code: ${code}.` : undefined,
		meta?.request_id ? `Request ID for support: ${meta.request_id}.` : undefined,
	];
	return {
		message: error?.message ?? `WizMessage answered with HTTP status ${status}`,
		description: parts.filter(Boolean).join(' '),
	};
}

export async function wizMessageRequest(
	this: IExecuteFunctions | ILoadOptionsFunctions,
	options: Omit<IHttpRequestOptions, 'baseURL'>,
	itemIndex?: number,
): Promise<IN8nHttpFullResponse> {
	let response: IN8nHttpFullResponse;
	try {
		response = (await this.helpers.httpRequestWithAuthentication.call(this, 'wizMessageApi', {
			baseURL: BASE_URL,
			timeout: TIMEOUT_MS,
			returnFullResponse: true,
			ignoreHttpStatusErrors: true,
			...options,
		})) as IN8nHttpFullResponse;
	} catch (error) {
		throw new NodeApiError(this.getNode(), error as JsonObject, {
			itemIndex,
			message: 'No answer from WizMessage',
			description:
				options.url.startsWith('/messages') && options.method === 'POST'
					? `${(error as Error).message}. The message may have been sent all the same, so check before you send it again.`
					: (error as Error).message,
		});
	}

	if (response.statusCode < 200 || response.statusCode > 299) {
		throw new NodeApiError(this.getNode(), (parseJson(response.body) ?? {}) as JsonObject, {
			itemIndex,
			httpCode: String(response.statusCode),
			...describeError(response.statusCode, response.body),
		});
	}
	return response;
}

/** POST JSON. The body goes out as text, so the signature covers exactly what is sent. */
export async function postJson(
	this: IExecuteFunctions,
	url: string,
	body: IDataObject,
	itemIndex: number,
): Promise<IDataObject> {
	const response = await wizMessageRequest.call(
		this,
		{
			method: 'POST',
			url,
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(body),
		},
		itemIndex,
	);
	return dataOf(response);
}

export async function getJson(
	this: IExecuteFunctions | ILoadOptionsFunctions,
	url: string,
	qs: IDataObject = {},
	itemIndex?: number,
): Promise<IDataObject> {
	return dataOf(await wizMessageRequest.call(this, { method: 'GET', url, qs }, itemIndex));
}

/** All entries of a paged list, or the first `limit` of them. */
export async function getList(
	this: IExecuteFunctions | ILoadOptionsFunctions,
	resource: 'contacts' | 'templates',
	limit = Infinity,
	filters: IDataObject = {},
	itemIndex?: number,
): Promise<IDataObject[]> {
	const pageSize = resource === 'contacts' ? 500 : 100;
	const entries: IDataObject[] = [];
	let after: string | undefined;
	do {
		const page = await getJson.call(
			this,
			`/${resource}`,
			{ ...filters, limit: Math.min(pageSize, limit - entries.length), ...(after && { after }) },
			itemIndex,
		);
		entries.push(...((page[resource] as IDataObject[]) ?? []));
		after = nextPage(page);
	} while (after && entries.length < limit);
	return entries;
}

export function nextPage(page: IDataObject): string | undefined {
	return (page.paging as { cursors?: { after?: string } } | undefined)?.cursors?.after;
}

function dataOf(response: IN8nHttpFullResponse): IDataObject {
	return ((parseJson(response.body) as IDataObject | undefined)?.data ?? {}) as IDataObject;
}
