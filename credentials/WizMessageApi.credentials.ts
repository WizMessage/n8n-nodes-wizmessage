import type {
	IAuthenticate,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

import { signedText, signRequest } from '../nodes/shared/signature';

export class WizMessageApi implements ICredentialType {
	name = 'wizMessageApi';

	displayName = 'WizMessage API';

	icon: Icon = {
		light: 'file:../icons/wizmessage.svg',
		dark: 'file:../icons/wizmessage.dark.svg',
	};

	documentationUrl = 'https://wizmessage.com/developers/authentication';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			placeholder: 'e.g. pk_live_...',
			description:
				'In WizMessage, open API Management and choose Connect your software. Keys for AI agents do not work here.',
		},
		{
			displayName: 'API Secret',
			name: 'apiSecret',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			placeholder: 'e.g. sk_live_...',
			description:
				'Shown once, together with the API key. It signs every request. Leave it empty only if you switched signed requests off for this key.',
		},
		{
			displayName: 'Webhook Secret',
			name: 'webhookSecret',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			placeholder: 'e.g. whsec_...',
			description:
				'Needed only for the WizMessage Trigger. Shown once when you set up the webhook of this API key.',
		},
	];

	authenticate: IAuthenticate = async (credentials, requestOptions) => {
		const headers: Record<string, string> = { 'X-API-Key': String(credentials.apiKey).trim() };
		const secret = String(credentials.apiSecret ?? '').trim();
		if (secret) {
			const timestamp = String(Math.floor(Date.now() / 1000));
			headers['X-Timestamp'] = timestamp;
			headers['X-API-Signature'] = signRequest(secret, timestamp, signedText(requestOptions.body));
		}
		return { ...requestOptions, headers: { ...requestOptions.headers, ...headers } };
	};

	// Asks for a message that cannot exist, because that call needs no permission of the key. "Message
	// not found" means the key works; the refusals below are answered before WizMessage looks.
	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://wizmessage.com/api/v1/external',
			url: '/messages/00000000-0000-0000-0000-000000000000',
			ignoreHttpStatusErrors: {
				ignore: true,
				except: [429, 500, 502, 503, 504, 520, 521, 522, 523, 524, 525, 526, 530],
			},
		},
		rules: [
			['INVALID_API_KEY', 'WizMessage does not know this API key. Copy the full key again.'],
			[
				'INVALID_SIGNATURE',
				'The API secret is missing or wrong. Use the sk_live_ value that belongs to this key.',
			],
			['TIMESTAMP_EXPIRED', 'The clock of your n8n server is more than 5 minutes off.'],
			['EXPIRED_API_KEY', 'This API key has expired.'],
			['REVOKED_API_KEY', 'This API key was revoked.'],
			['SUSPENDED_API_KEY', 'This API key is switched off in WizMessage.'],
			['IP_NOT_ALLOWED', 'This API key does not accept calls from the address of your n8n server.'],
			[
				'PERMISSION_DENIED',
				'This kind of key cannot be used here. Create one in API Management with Connect your software.',
			],
			['ACCOUNT_NOT_ACTIVE', 'The WhatsApp number of this API key is not connected.'],
			['SUBSCRIPTION_REQUIRED', 'The API needs an active Wiz Bot or Wiz Pro plan.'],
		].map(([value, message]) => ({
			type: 'responseSuccessBody' as const,
			properties: { key: 'error.code', value, message },
		})),
	};
}
