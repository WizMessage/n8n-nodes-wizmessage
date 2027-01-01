import type { INodeProperties } from 'n8n-workflow';

const sends = [
	'sendButtons',
	'sendContact',
	'sendList',
	'sendMedia',
	'sendReaction',
	'sendTemplate',
	'sendText',
];

const show = (resource: string, ...operation: string[]) => ({
	show: { resource: [resource], operation },
});

const reference: INodeProperties = {
	displayName: 'Reference',
	name: 'reference',
	type: 'string',
	default: '',
	placeholder: 'e.g. order-1042',
	description:
		'Your own ID for this message, up to 100 characters. It comes back in delivery reports and in Message: Get.',
};

const binaryField: INodeProperties = {
	displayName: 'Input Data Field Name',
	name: 'binaryPropertyName',
	type: 'string',
	required: true,
	default: 'data',
	hint: 'The name of the input field that holds the file',
};

const template: INodeProperties = {
	displayName: 'Template',
	name: 'template',
	type: 'resourceLocator',
	required: true,
	default: { mode: 'list', value: '' },
	description: 'The template to use. The list needs the permission View Templates on the API key.',
	modes: [
		{
			displayName: 'From List',
			name: 'list',
			type: 'list',
			typeOptions: { searchListMethod: 'searchTemplates', searchable: true },
		},
		{ displayName: 'By Name', name: 'name', type: 'string', placeholder: 'e.g. order_update' },
	],
};

const returnAll = (resource: string): INodeProperties => ({
	displayName: 'Return All',
	name: 'returnAll',
	type: 'boolean',
	default: false,
	displayOptions: show(resource, 'getAll'),
	description: 'Whether to return all results or only up to a given limit',
});

const limit = (resource: string): INodeProperties => ({
	displayName: 'Limit',
	name: 'limit',
	type: 'number',
	typeOptions: { minValue: 1 },
	default: 50,
	displayOptions: { show: { resource: [resource], operation: ['getAll'], returnAll: [false] } },
	description: 'Max number of results to return',
});

export const properties: INodeProperties[] = [
	{
		displayName: 'Resource',
		name: 'resource',
		type: 'options',
		noDataExpression: true,
		options: [
			{ name: 'Contact', value: 'contact' },
			{ name: 'Media', value: 'media' },
			{ name: 'Message', value: 'message' },
			{ name: 'Template', value: 'template' },
		],
		default: 'message',
	},

	// Operations
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['message'] } },
		options: [
			{
				name: 'Get',
				value: 'get',
				action: 'Get a message',
				description: 'Look up the delivery status of a message sent with this API key',
			},
			{
				name: 'Send Buttons',
				value: 'sendButtons',
				action: 'Send reply buttons',
				description: 'Send a message with up to three reply buttons',
			},
			{
				name: 'Send Contact Card',
				value: 'sendContact',
				action: 'Send a contact card',
				description: 'Send the name and number of a person or a company',
			},
			{
				name: 'Send List',
				value: 'sendList',
				action: 'Send a list of choices',
				description: 'Send a message with a button that opens a list',
			},
			{
				name: 'Send Media',
				value: 'sendMedia',
				action: 'Send a media message',
				description: 'Send a document, image, video or audio file',
			},
			{
				name: 'Send Reaction',
				value: 'sendReaction',
				action: 'React to a message',
				description: 'React to a message with an emoji',
			},
			{
				name: 'Send Template',
				value: 'sendTemplate',
				action: 'Send a template message',
				description:
					'Send an approved template. It can start or reopen a conversation at any time.',
			},
			{
				name: 'Send Text',
				value: 'sendText',
				action: 'Send a text message',
				description: 'Send a free-form text to somebody who wrote to you in the last 24 hours',
			},
		],
		default: 'sendText',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['media'] } },
		options: [
			{
				name: 'Download',
				value: 'download',
				action: 'Download a file',
				description: 'Download a file that a customer sent or that you uploaded',
			},
			{
				name: 'Upload',
				value: 'upload',
				action: 'Upload a file',
				description: 'Upload a file once and send it as often as you like for 30 days',
			},
		],
		default: 'download',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['template'] } },
		options: [
			{
				name: 'Get',
				value: 'get',
				action: 'Get a template',
				description: 'Read one template with its text and variables',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many templates',
				description: 'List the templates of the account with their status',
			},
		],
		default: 'getAll',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['contact'] } },
		options: [
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many contacts',
				description: 'List the contacts of the WhatsApp number this API key belongs to',
			},
		],
		default: 'getAll',
	},

	// Message: every send
	{
		displayName:
			'WhatsApp delivers this message only within 24 hours of the last message from the customer. At any other time, send a template.',
		name: 'windowNotice',
		type: 'notice',
		default: '',
		displayOptions: show(
			'message',
			...sends.filter((name) => name !== 'sendTemplate' && name !== 'sendReaction'),
		),
	},
	{
		displayName: 'To',
		name: 'to',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. +447700900123',
		displayOptions: show('message', ...sends),
		description:
			'The WhatsApp number of the recipient with the country code. The number from a WizMessage Trigger works as it is.',
	},

	// Message: Send Text
	{
		displayName: 'Text',
		name: 'text',
		type: 'string',
		typeOptions: { rows: 4 },
		required: true,
		default: '',
		placeholder: 'e.g. Your parcel is ready to collect.',
		displayOptions: show('message', 'sendText'),
		description: 'The text of the message, up to 4,096 characters',
	},

	// Message: Send Template
	{ ...template, displayOptions: show('message', 'sendTemplate') },
	{
		displayName: 'Language Name or ID',
		name: 'language',
		type: 'options',
		typeOptions: {
			loadOptionsMethod: 'getTemplateLanguages',
			loadOptionsDependsOn: ['template.value'],
		},
		required: true,
		default: '',
		displayOptions: show('message', 'sendTemplate'),
		description:
			'The language of the template. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
	},
	{
		displayName: 'Variables',
		name: 'variables',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true },
		placeholder: 'Add Variable',
		default: {},
		displayOptions: show('message', 'sendTemplate'),
		description:
			'The values of the template. Use the variable names of the template, or body_1, body_2 and so on for numbered places.',
		options: [
			{
				displayName: 'Variable',
				name: 'variable',
				values: [
					{
						displayName: 'Name',
						name: 'name',
						type: 'string',
						required: true,
						default: '',
						placeholder: 'e.g. body_1',
						description:
							'For example body_1, header_1, header_media, button_1_url_suffix or button_1_copy_code. If you renamed a variable in API Management, use your own name.',
					},
					{
						displayName: 'Value',
						name: 'value',
						type: 'string',
						required: true,
						default: '',
						description:
							'The value for this message. For header_media, the public address of a file or a media ID from Media: Upload.',
					},
				],
			},
		],
	},

	// Message: Send Media
	{
		displayName: 'Media Type',
		name: 'mediaType',
		type: 'options',
		options: [
			{ name: 'Audio', value: 'audio' },
			{ name: 'Document', value: 'document' },
			{ name: 'Image', value: 'image' },
			{ name: 'Video', value: 'video' },
		],
		default: 'document',
		displayOptions: show('message', 'sendMedia'),
	},
	{
		displayName: 'File Source',
		name: 'mediaSource',
		type: 'options',
		options: [
			{
				name: 'Input Data',
				value: 'binary',
				description: 'Upload a file from the previous node, then send it',
			},
			{ name: 'Link', value: 'link', description: 'Use a public address that WhatsApp can open' },
			{ name: 'Media ID', value: 'mediaId', description: 'Use a file from Media: Upload' },
		],
		default: 'link',
		displayOptions: show('message', 'sendMedia'),
	},
	{
		...binaryField,
		displayOptions: {
			show: { resource: ['message'], operation: ['sendMedia'], mediaSource: ['binary'] },
		},
	},
	{
		displayName: 'Link',
		name: 'link',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. https://example.com/invoice-1042.pdf',
		displayOptions: {
			show: { resource: ['message'], operation: ['sendMedia'], mediaSource: ['link'] },
		},
		description: 'The public address of the file',
	},
	{
		displayName: 'Media ID',
		name: 'mediaId',
		type: 'string',
		required: true,
		default: '',
		displayOptions: {
			show: { resource: ['message'], operation: ['sendMedia'], mediaSource: ['mediaId'] },
		},
		description: 'The media_id that Media: Upload returned. It works for 30 days.',
	},

	// Message: Send Buttons and Send List
	{
		displayName: 'Text',
		name: 'body',
		type: 'string',
		typeOptions: { rows: 3 },
		required: true,
		default: '',
		placeholder: 'e.g. When shall we deliver?',
		displayOptions: show('message', 'sendButtons', 'sendList'),
		description: 'The text of the message, up to 1,024 characters',
	},
	{
		displayName: 'Buttons',
		name: 'buttons',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true, maxValue: 3 },
		placeholder: 'Add Button',
		required: true,
		default: { button: [{ title: '', id: '' }] },
		displayOptions: show('message', 'sendButtons'),
		description:
			'One to three buttons. The answer of the customer arrives as a text with the label.',
		options: [
			{
				displayName: 'Button',
				name: 'button',
				values: [
					{
						displayName: 'Label',
						name: 'title',
						type: 'string',
						required: true,
						default: '',
						placeholder: 'e.g. Yes',
						description: 'What the customer sees, up to 20 characters',
					},
					{
						displayName: 'ID',
						name: 'id',
						type: 'string',
						default: '',
						description: 'Your own ID of the button. The label is used when this is empty.',
					},
				],
			},
		],
	},
	{
		displayName: 'Button Label',
		name: 'listButton',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. Choose a time',
		displayOptions: show('message', 'sendList'),
		description: 'The label of the button that opens the list, up to 20 characters',
	},
	{
		displayName: 'Sections',
		name: 'sections',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true },
		placeholder: 'Add Section',
		required: true,
		default: { section: [{ title: '', rows: {} }] },
		displayOptions: show('message', 'sendList'),
		description:
			'The choices, in one or more sections. The choice of the customer arrives as a text.',
		options: [
			{
				displayName: 'Section',
				name: 'section',
				values: [
					{
						displayName: 'Title',
						name: 'title',
						type: 'string',
						default: '',
						placeholder: 'e.g. Tomorrow',
						description:
							'The heading of the section, up to 24 characters. Needed with two or more sections.',
					},
					{
						displayName: 'Choices',
						name: 'rows',
						type: 'fixedCollection',
						typeOptions: { multipleValues: true },
						placeholder: 'Add Choice',
						default: {},
						options: [
							{
								displayName: 'Choice',
								name: 'row',
								values: [
									{
										displayName: 'Title',
										name: 'title',
										type: 'string',
										required: true,
										default: '',
										placeholder: 'e.g. 9:00 to 12:00',
										description: 'What the customer sees, up to 24 characters',
									},
									{
										displayName: 'Description',
										name: 'description',
										type: 'string',
										default: '',
										description: 'A second line, up to 72 characters',
									},
									{
										displayName: 'ID',
										name: 'id',
										type: 'string',
										default: '',
										description: 'Your own ID of the choice. The title is used when this is empty.',
									},
								],
							},
						],
					},
				],
			},
		],
	},

	// Message: Send Contact Card
	{
		displayName: 'Name',
		name: 'contactName',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. Nathan Smith',
		displayOptions: show('message', 'sendContact'),
		description: 'The name on the card',
	},
	{
		displayName: 'Phone',
		name: 'contactPhone',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. +447700900456',
		displayOptions: show('message', 'sendContact'),
		description: 'The number on the card with the country code',
	},

	// Message: Send Reaction
	{
		displayName: 'WhatsApp Message ID',
		name: 'whatsappMessageId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. wamid.EXAMPLE',
		displayOptions: show('message', 'sendReaction'),
		description:
			'The ID of the message to react to. It starts with wamid. and is the message_id of a WizMessage Trigger, or the whatsapp_message_id of a message you sent.',
	},
	{
		displayName: 'Emoji',
		name: 'emoji',
		type: 'string',
		required: true,
		default: '',
		displayOptions: show('message', 'sendReaction'),
		description: 'One emoji. It replaces an earlier reaction of yours.',
	},

	// Message: optional fields
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('message', 'sendText', 'sendReaction'),
		options: [reference],
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('message', 'sendTemplate'),
		options: [
			{
				displayName: 'Header File Name',
				name: 'headerFilename',
				type: 'string',
				default: '',
				placeholder: 'e.g. Invoice 1042.pdf',
				description: 'The name the customer sees when the header of the template is a document',
			},
			{
				displayName: 'Header Location',
				name: 'headerLocation',
				type: 'fixedCollection',
				placeholder: 'Add Location',
				default: {},
				description: 'The place, when the header of the template is a location',
				options: [
					{
						displayName: 'Location',
						name: 'location',
						values: [
							{
								displayName: 'Address',
								name: 'address',
								type: 'string',
								default: '',
							},
							{
								displayName: 'Latitude',
								name: 'latitude',
								type: 'number',
								typeOptions: { numberPrecision: 6 },
								default: 0,
							},
							{
								displayName: 'Longitude',
								name: 'longitude',
								type: 'number',
								typeOptions: { numberPrecision: 6 },
								default: 0,
							},
							{
								displayName: 'Name',
								name: 'name',
								type: 'string',
								default: '',
							},
						],
					},
				],
			},
			reference,
		],
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('message', 'sendMedia'),
		options: [
			{
				displayName: 'Caption',
				name: 'caption',
				type: 'string',
				default: '',
				description: 'The text under the file, up to 1,024 characters. Audio cannot have one.',
			},
			{
				displayName: 'File Name',
				name: 'filename',
				type: 'string',
				default: '',
				placeholder: 'e.g. Invoice 1042.pdf',
				description: 'The name the customer sees. Documents only.',
			},
			reference,
		],
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('message', 'sendButtons', 'sendList'),
		options: [
			{
				displayName: 'Footer',
				name: 'footer',
				type: 'string',
				default: '',
				description: 'A small line below the text, up to 60 characters',
			},
			{
				displayName: 'Header',
				name: 'header',
				type: 'string',
				default: '',
				description: 'A short line above the text, up to 60 characters',
			},
			reference,
		],
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('message', 'sendContact'),
		options: [
			{
				displayName: 'Company',
				name: 'company',
				type: 'string',
				default: '',
			},
			{
				displayName: 'Email',
				name: 'email',
				type: 'string',
				placeholder: 'e.g. nathan@example.com',
				default: '',
			},
			{
				displayName: 'Job Title',
				name: 'jobTitle',
				type: 'string',
				default: '',
			},
			reference,
		],
	},

	// Message: Get
	{
		displayName: 'Message ID',
		name: 'messageId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. 0b9d7c1e-2f4a-4c55-9a5e-6a1f0c2d3e4f',
		displayOptions: show('message', 'get'),
		description: 'The message_id that a send operation returned, not the ID that starts with wamid',
	},
	{
		displayName: 'Simplify',
		name: 'simplify',
		type: 'boolean',
		default: true,
		displayOptions: show('message', 'get'),
		description: 'Whether to return a simplified version of the response instead of the raw data',
	},

	// Media
	{ ...binaryField, displayOptions: show('media', 'upload') },
	{
		displayName: 'Media ID',
		name: 'mediaId',
		type: 'string',
		required: true,
		default: '',
		displayOptions: show('media', 'download'),
		description:
			'The ID of the file. For a file from a customer, take it from the message in the WizMessage Trigger. It works for 7 days.',
	},
	{
		displayName: 'Put Output File in Field',
		name: 'outputField',
		type: 'string',
		required: true,
		default: 'data',
		displayOptions: show('media', 'download'),
		hint: 'The name of the output field to put the file in',
	},
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: show('media', 'download'),
		options: [
			{
				displayName: 'File Name',
				name: 'fileName',
				type: 'string',
				default: '',
				placeholder: 'e.g. photo.jpg',
				description: 'The name of the output file. The media ID is used when this is empty.',
			},
		],
	},

	// Template
	{ ...template, displayOptions: show('template', 'get') },

	// Lists
	returnAll('template'),
	limit('template'),
	returnAll('contact'),
	limit('contact'),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: show('contact', 'getAll'),
		options: [
			{
				displayName: 'Source',
				name: 'source',
				type: 'options',
				options: [
					{
						name: 'Address Book',
						value: 'address_book',
						description: 'Contacts from the phone of the number',
					},
					{ name: 'Chat', value: 'chat', description: 'Contacts who have a chat with the number' },
				],
				default: 'chat',
				description: 'Where the number knows the contact from. Both sources when left out.',
			},
		],
	},
];
