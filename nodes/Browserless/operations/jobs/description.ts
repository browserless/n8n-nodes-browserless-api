import type { INodeProperties } from 'n8n-workflow';

export const jobFields: INodeProperties[] = [
	{
		displayName: 'Job ID',
		name: 'jobId',
		type: 'string',
		default: '',
		required: true,
		displayOptions: {
			show: {
				operation: [
					'agentRunGet',
					'agentRunCancel',
					'crawlGet',
					'crawlCancel',
					'batchScrapeGet',
					'batchScrapeCancel',
				],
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
				operation: ['agentRunList', 'crawlList'],
			},
		},
		options: [
			{
				displayName: 'Cursor',
				name: 'cursor',
				type: 'string',
				default: '',
				description: 'Pagination cursor from the previous response',
			},
			{
				displayName: 'Limit',
				name: 'limit',
				type: 'number',
				default: 50,
				description: 'Max number of results to return',
				typeOptions: {
					minValue: 1,
					maxValue: 100,
				},
			},
			{
				displayName: 'Status',
				name: 'status',
				type: 'string',
				default: '',
				description: 'Optional run or crawl status filter',
			},
		],
	},
	{
		displayName: 'Skip',
		name: 'skip',
		type: 'number',
		default: 0,
		description: 'Number of result pages to skip',
		typeOptions: {
			minValue: 0,
		},
		displayOptions: {
			show: {
				operation: ['crawlGet', 'batchScrapeGet'],
			},
		},
	},
	{
		displayName: 'Wait for Result',
		name: 'waitForResult',
		type: 'boolean',
		default: false,
		description: 'Whether to wait for completion; otherwise return the job ID immediately',
		displayOptions: {
			show: {
				operation: ['crawl', 'batchScrape'],
			},
		},
	},
	{
		displayName: 'Max Wait',
		name: 'maxWait',
		type: 'number',
		default: 900000,
		description: 'Maximum wait in milliseconds; a timeout leaves the job running',
		typeOptions: {
			minValue: 1000,
		},
		displayOptions: {
			show: {
				operation: ['crawl', 'batchScrape'],
				waitForResult: [true],
			},
		},
	},
];
