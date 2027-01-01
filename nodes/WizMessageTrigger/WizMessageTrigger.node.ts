import {
	NodeConnectionTypes,
	NodeOperationError,
	type IDataObject,
	type IHookFunctions,
	type INodeType,
	type INodeTypeDescription,
	type IWebhookFunctions,
	type IWebhookResponseData,
} from 'n8n-workflow';

import { isWebhookSignatureValid } from '../shared/signature';

/** Size of the list of handled events, which catches a second delivery of the same one. */
const REMEMBERED_EVENTS = 200;

export class WizMessageTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'WizMessage Trigger',
		name: 'wizMessageTrigger',
		icon: {
			light: 'file:../../icons/wizmessage.svg',
			dark: 'file:../../icons/wizmessage.dark.svg',
		},
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["events"].join(", ")}}',
		description:
			'Starts the workflow when a WhatsApp message arrives or its delivery status changes',
		defaults: { name: 'WizMessage Trigger' },
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'wizMessageApi', required: true }],
		webhooks: [
			{ name: 'default', httpMethod: 'POST', responseMode: 'onReceived', path: 'webhook' },
		],
		properties: [
			{
				displayName:
					'Copy the webhook URL above into WizMessage: open the API key in API Management, go to Webhooks, choose the payload format WizMessage (v1) and tick the events you want. Put the webhook secret it shows into the credential. Use the production URL there, because the test URL works only while n8n listens for a test event.',
				name: 'setupNotice',
				type: 'notice',
				default: '',
			},
			{
				displayName: 'Events',
				name: 'events',
				type: 'multiOptions',
				required: true,
				default: ['message.received'],
				description: 'The events that start the workflow. Tick the same ones in WizMessage.',
				options: [
					{
						name: 'Message Delivered',
						value: 'message.delivered',
						description: 'A message reached the phone of the customer',
					},
					{
						name: 'Message Failed',
						value: 'message.failed',
						description: 'A message could not be delivered',
					},
					{
						name: 'Message Read',
						value: 'message.read',
						description: 'The customer read a message',
					},
					{
						name: 'Message Received',
						value: 'message.received',
						description:
							'A customer wrote to you. Arrives only while the bot of the number is set to Webhook in Bot Settings.',
					},
					{
						name: 'Message Sent',
						value: 'message.sent',
						description:
							'A message was sent from your number, by the API, the app, the inbox or a bot',
					},
					{
						name: 'Reaction',
						value: 'message.reaction',
						description: 'Somebody reacted to a message with an emoji',
					},
				],
			},
		],
	};

	// The address is entered by hand in WizMessage, because the API has no call for it. So there is
	// nothing to register here; the first method only makes sure that signatures can be checked.
	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const { webhookSecret } = await this.getCredentials('wizMessageApi');
				if (!String(webhookSecret ?? '').trim()) {
					throw new NodeOperationError(
						this.getNode(),
						'The WizMessage credential has no webhook secret',
						{
							description:
								'Open the API key in API Management, go to Webhooks and copy the secret that starts with whsec_ into the credential.',
						},
					);
				}
				return true;
			},
			async create(this: IHookFunctions): Promise<boolean> {
				return true;
			},
			async delete(this: IHookFunctions): Promise<boolean> {
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const headers = this.getHeaderData();
		const { webhookSecret } = await this.getCredentials('wizMessageApi');
		const { rawBody } = this.getRequestObject();

		if (
			!rawBody ||
			!isWebhookSignatureValid(
				String(webhookSecret ?? '').trim(),
				headers['x-webhook-timestamp'],
				headers['x-webhook-signature'],
				rawBody,
			)
		) {
			// WizMessage shows this text in the webhook log of the key.
			const reason = headers['x-hub-signature-256']
				? 'Choose the payload format WizMessage (v1) for this webhook.'
				: 'The signature does not match. Check the webhook secret in the n8n credential and the clock of the n8n server.';
			this.getResponseObject().status(401).send(reason);
			return { noWebhookResponse: true };
		}

		const body = this.getBodyData();
		const event = String(body.event);

		// A test event from WizMessage is for trying the address, not for a live workflow.
		const wanted =
			event === 'webhook.test'
				? this.getMode() === 'manual'
				: (this.getNodeParameter('events', []) as string[]).includes(event);
		if (!wanted) return { webhookResponse: 'Ignored' };

		const messageId = (body.data as IDataObject | undefined)?.message_id;
		if (messageId) {
			const memory = this.getWorkflowStaticData('node') as { seen?: string[] };
			const key = `${event}:${String(messageId)}`;
			if (memory.seen?.includes(key)) return { webhookResponse: 'Already received' };
			memory.seen = [...(memory.seen ?? []), key].slice(-REMEMBERED_EVENTS);
		}

		return { workflowData: [this.helpers.returnJsonArray(body)] };
	}
}
