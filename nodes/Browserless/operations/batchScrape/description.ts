import type { INodeProperties } from 'n8n-workflow';

export const batchScrapeFields: INodeProperties[] = [
	{
		displayName: 'URLs',
		name: 'urls',
		type: 'json',
		default: '["https://example.com"]',
		description: 'JSON array of URLs to scrape',
		required: true,
		displayOptions: {
			show: {
				operation: ['batchScrape'],
			},
		},
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		default: {},
		placeholder: 'Add Field',
		displayOptions: {
			show: {
				operation: ['batchScrape'],
			},
		},
		options: [
			{
				displayName: 'Exclude Tags',
				name: 'excludeTags',
				type: 'string',
				default: '',
			},
			{
				displayName: 'Formats',
				name: 'formats',
				type: 'multiOptions',
				default: ['markdown'],
				options: [
					{
						name: 'HTML',
						value: 'html',
					},
					{
						name: 'Markdown',
						value: 'markdown',
					},
					{
						name: 'Raw Text',
						value: 'rawText',
					},
				],
			},
			{
				displayName: 'Headers',
				name: 'headers',
				type: 'json',
				default: '{}',
			},
			{
				displayName: 'Ignore Invalid URLs',
				name: 'ignoreInvalidURLs',
				type: 'boolean',
				default: true,
				description: 'Whether to skip and report invalid URLs',
			},
			{
				displayName: 'Include Tags',
				name: 'includeTags',
				type: 'string',
				default: '',
			},
			{
				displayName: 'Only Main Content',
				name: 'onlyMainContent',
				type: 'boolean',
				default: true,
				description: 'Whether to extract only main content',
			},
			{
				displayName: 'Profile',
				name: 'profile',
				type: 'string',
				default: '',
				description: 'Name of a saved authentication profile',
			},
			{
				displayName: 'Proxy',
				name: 'proxy',
				type: 'options',
				default: 'residential',
				options: [
					{
						name: 'Datacenter',
						value: 'datacenter',
					},
					{
						name: 'Residential',
						value: 'residential',
					},
				],
			},
			{
				displayName: 'Timeout',
				name: 'timeout',
				type: 'number',
				default: 150000,
				description: 'Navigation timeout in milliseconds',
			},
			{
				displayName: 'Wait For',
				name: 'waitFor',
				type: 'number',
				default: 0,
				description: 'Milliseconds to wait after load',
			},
			{
				displayName: 'Webhook Events',
				name: 'webhookEvents',
				type: 'multiOptions',
				default: [],
				options: [
					{
						name: 'Completed',
						value: 'completed',
					},
					{
						name: 'Failed',
						value: 'failed',
					},
					{
						name: 'Page',
						value: 'page',
					},
				],
			},
			{
				displayName: 'Webhook URL',
				name: 'webhookUrl',
				type: 'string',
				default: '',
			},
		],
	},
];
