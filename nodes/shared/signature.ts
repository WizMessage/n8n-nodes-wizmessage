import { createHash, createHmac, timingSafeEqual } from 'crypto';

const MAX_WEBHOOK_AGE_SECONDS = 300;

/** The text a request signs: the JSON exactly as sent. A GET and a file upload sign an empty text. */
export function signedText(body: unknown): string {
	if (typeof body === 'string') return body;
	if (body === null || typeof body !== 'object') return '';
	const prototype = Object.getPrototypeOf(body);
	const isPlainJson = Array.isArray(body) || prototype === Object.prototype || prototype === null;
	return isPlainJson && Object.keys(body).length > 0 ? JSON.stringify(body) : '';
}

/** The key is the hex SHA-256 of the API secret, the text is `timestamp.body`. */
export function signRequest(secret: string, timestamp: string, text: string): string {
	const key = createHash('sha256').update(secret).digest('hex');
	return createHmac('sha256', key).update(`${timestamp}.${text}`).digest('hex');
}

/** Webhooks are signed with the webhook secret as it is, over the raw bytes that arrive. */
export function isWebhookSignatureValid(
	secret: string,
	timestamp: unknown,
	signature: unknown,
	rawBody: Buffer | string,
	nowSeconds = Date.now() / 1000,
): boolean {
	if (!secret || typeof timestamp !== 'string' || !/^\d+$/.test(timestamp)) return false;
	if (typeof signature !== 'string' || !/^[0-9a-f]{64}$/i.test(signature)) return false;
	if (Math.abs(nowSeconds - Number(timestamp)) > MAX_WEBHOOK_AGE_SECONDS) return false;

	const expected = createHmac('sha256', secret).update(`${timestamp}.`).update(rawBody).digest();
	return timingSafeEqual(expected, Buffer.from(signature, 'hex'));
}
