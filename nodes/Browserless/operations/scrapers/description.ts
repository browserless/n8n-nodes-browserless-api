import type { INodeProperties } from 'n8n-workflow';

export const scraperFields: INodeProperties[] = [
	{
		displayName: 'Scraper',
		name: 'scraper',
		type: 'string',
		default: '',
		description: 'Scraper name from List Scrapers',
		required: true,
		displayOptions: {
			show: {
				operation: ['scraperRun'],
			},
		},
	},
	{
		displayName: 'Scraper API',
		name: 'scraperApi',
		type: 'string',
		default: '',
		description: 'API name from List Scrapers',
		required: true,
		displayOptions: {
			show: {
				operation: ['scraperRun'],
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
				operation: ['scraperRun'],
			},
		},
		options: [
			{
				displayName: 'Parameters',
				name: 'params',
				type: 'json',
				default: '{}',
				description: 'API-specific parameters from List Scrapers',
			},
			{
				displayName: 'Timeout',
				name: 'timeout',
				type: 'number',
				default: 30000,
				description: 'Job timeout in milliseconds',
			},
			{
				displayName: 'URL',
				name: 'url',
				type: 'string',
				default: '',
				description: 'Target URL for URL-addressed scraper APIs',
			},
		],
	},
];
