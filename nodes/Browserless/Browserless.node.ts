import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeProperties,
	INodePropertyOptions,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import { getUrlField, getWaitOptions } from './shared/descriptions';
import { connectionOptions } from './shared/connectionOptions';

import { smartScrapeFields } from './operations/smartScrape/description';
import { screenshotFields } from './operations/screenshot/description';
import { pdfFields } from './operations/pdf/description';
import { searchFields } from './operations/search/description';
import { mapFields } from './operations/map/description';
import { functionFields } from './operations/function/description';
import { exportFields } from './operations/export/description';
import { performanceFields } from './operations/performance/description';
import { crawlFields } from './operations/crawl/description';
import { agentRunFields } from './operations/agentRun/description';

import { execute as executeSmartScrape } from './operations/smartScrape/execute';
import { execute as executeScreenshot } from './operations/screenshot/execute';
import { execute as executePdf } from './operations/pdf/execute';
import { execute as executeSearch } from './operations/search/execute';
import { execute as executeMap } from './operations/map/execute';
import { execute as executeFunction } from './operations/function/execute';
import { execute as executeExport } from './operations/export/execute';
import { execute as executePerformance } from './operations/performance/execute';
import { execute as executeCrawl } from './operations/crawl/execute';
import { execute as executeAgentRun } from './operations/agentRun/execute';

import { jobFields } from './operations/jobs/description';
import { execute as executeJob } from './operations/jobs/execute';

import { batchScrapeFields } from './operations/batchScrape/description';
import { execute as executeBatchScrape } from './operations/batchScrape/execute';

import { scraperFields } from './operations/scrapers/description';
import { execute as executeScraper } from './operations/scrapers/execute';

import { unblockFields } from './operations/unblock/description';
import { execute as executeUnblock } from './operations/unblock/execute';

// Operations that accept a URL parameter
const URL_OPERATIONS = [
	'smartScrape',
	'screenshot',
	'pdf',
	'mapUrls',
	'exportContent',
	'performanceAudit',
	'crawl',
	'unblock',
];

// Browser-based operations that accept Puppeteer options (viewport, cookies, auth, waitFor, etc.)
const BROWSER_OPERATIONS = ['screenshot', 'pdf'];

const operationOptions: INodePropertyOptions[] = [
	{
		name: 'Batch Scrape',
		value: 'batchScrape',
		description: 'Scrape a list of URLs asynchronously',
		action: 'Scrape a batch of urls',
	},
	{
		name: 'Cancel Agent Run',
		value: 'agentRunCancel',
		description: 'Cancel Agent Run and return the API response',
		action: 'Cancel agent run',
	},
	{
		name: 'Cancel Batch Scrape',
		value: 'batchScrapeCancel',
		description: 'Cancel Batch Scrape and return the API response',
		action: 'Cancel batch scrape',
	},
	{
		name: 'Cancel Crawl',
		value: 'crawlCancel',
		description: 'Cancel Crawl and return the API response',
		action: 'Cancel crawl',
	},
	{
		name: 'Crawl',
		value: 'crawl',
		description: 'Crawl a website and extract content from every page',
		action: 'Crawl a website',
	},
	{
		name: 'Export',
		value: 'exportContent',
		description: 'Fetch a URL and stream it in its native content type',
		action: 'Export page content',
	},
	{
		name: 'Get Agent Run',
		value: 'agentRunGet',
		description: 'Get Agent Run and return the API response',
		action: 'Get agent run',
	},
	{
		name: 'Get Batch Scrape',
		value: 'batchScrapeGet',
		description: 'Get Batch Scrape and return the API response',
		action: 'Get batch scrape',
	},
	{
		name: 'Get Crawl',
		value: 'crawlGet',
		description: 'Get Crawl and return the API response',
		action: 'Get crawl',
	},
	{
		name: 'List Agent Runs',
		value: 'agentRunList',
		description: 'List Agent Runs and return the API response',
		action: 'List agent runs',
	},
	{
		name: 'List Crawls',
		value: 'crawlList',
		description: 'List Crawls and return the API response',
		action: 'List crawls',
	},
	{
		name: 'List Scrapers',
		value: 'scraperList',
		description: 'List available scrapers and their APIs',
		action: 'List available scrapers',
	},
	{
		name: 'Map URLs',
		value: 'mapUrls',
		description: 'Discover URLs on a site or within its sitemap',
		action: 'Discover links on a site',
	},
	{
		name: 'PDF',
		value: 'pdf',
		description: 'Generate a PDF document from a web page',
		action: 'Generate a PDF',
	},
	{
		name: 'Performance Audit',
		value: 'performanceAudit',
		description: 'Run Lighthouse audits for performance, SEO, and accessibility',
		action: 'Run a performance audit',
	},
	{
		name: 'Run Agent',
		value: 'agentRun',
		description: 'Give the browser agent a natural-language task and return its answer',
		action: 'Run a browser agent task',
	},
	{
		name: 'Run Function',
		value: 'runFunction',
		description: 'Execute custom JavaScript/Puppeteer code server-side',
		action: 'Run a custom function',
	},
	{
		name: 'Run Scraper',
		value: 'scraperRun',
		description: 'Run a named scraper API',
		action: 'Run a scraper API',
	},
	{
		name: 'Screenshot',
		value: 'screenshot',
		description: 'Capture a screenshot of a page as PNG, JPEG, or WebP',
		action: 'Take a screenshot',
	},
	{
		name: 'Search',
		value: 'search',
		description: 'Search the web and return results',
		action: 'Search the web',
	},
	{
		name: 'Smart Scrape',
		value: 'smartScrape',
		description: 'Scrape a page with automatic fallbacks for blocked or JS-heavy sites',
		action: 'Smart scrape a page',
	},
	{
		name: 'Unblock',
		value: 'unblock',
		description: 'Get content and cookies from a protected page',
		action: 'Unblock a page',
	},
];

const resources = [
	{
		name: 'Agent',
		value: 'agent',
		operations: ['agentRun', 'agentRunGet', 'agentRunList', 'agentRunCancel'],
		defaultOperation: 'agentRun',
	},
	{
		name: 'Batch Scrape',
		value: 'batchScrape',
		operations: ['batchScrape', 'batchScrapeGet', 'batchScrapeCancel'],
		defaultOperation: 'batchScrape',
	},
	{
		name: 'Browser',
		value: 'browser',
		operations: ['runFunction', 'performanceAudit'],
		defaultOperation: 'runFunction',
	},
	{
		name: 'Crawl',
		value: 'crawl',
		operations: ['crawl', 'crawlGet', 'crawlList', 'crawlCancel'],
		defaultOperation: 'crawl',
	},
	{
		name: 'Discovery',
		value: 'discovery',
		operations: ['search', 'mapUrls'],
		defaultOperation: 'search',
	},
	{
		name: 'Page',
		value: 'page',
		operations: ['smartScrape', 'screenshot', 'pdf', 'exportContent', 'unblock'],
		defaultOperation: 'smartScrape',
	},
	{
		name: 'Scraper',
		value: 'scraper',
		operations: ['scraperRun', 'scraperList'],
		defaultOperation: 'scraperRun',
	},
];

export class Browserless implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Browserless',
		name: 'browserless',
		icon: { light: 'file:browserless.svg', dark: 'file:browserless.svg' },
		group: ['transform'],
		version: [1, 2],
		subtitle: '={{ $parameter["operation"] }}',
		description: 'Interact with the Browserless headless browser API',
		defaults: {
			name: 'Browserless',
		},
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [
			{
				name: 'browserlessApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { '@version': [2] } },
				options: resources.map(({ name, value }) => ({ name, value })),
				default: 'page',
			},
			// Existing workflows retain their flat selector and saved operation values.
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { '@version': [1] } },
				options: operationOptions,
				default: 'smartScrape',
			},
			...resources.map(
				({ value, operations, defaultOperation }): INodeProperties => ({
					displayName: 'Operation',
					name: 'operation',
					type: 'options',
					noDataExpression: true,
					displayOptions: { show: { '@version': [2], resource: [value] } },
					options: operationOptions.filter((option) => operations.includes(option.value as string)),
					default: defaultOperation,
				}),
			),

			// Shared URL field for operations that need it
			getUrlField(URL_OPERATIONS),

			// Shared wait/navigation options
			getWaitOptions(BROWSER_OPERATIONS),
			connectionOptions,

			// Operation-specific fields
			...smartScrapeFields,
			...screenshotFields,
			...pdfFields,
			...searchFields,
			...mapFields,
			...functionFields,
			...exportFields,
			...performanceFields,
			...crawlFields,
			...jobFields,
			...batchScrapeFields,
			...scraperFields,
			...unblockFields,
			...agentRunFields,
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const operation = this.getNodeParameter('operation', i) as string;

				let result: INodeExecutionData[];

				switch (operation) {
					case 'agentRunGet':
					case 'agentRunList':
					case 'agentRunCancel':
					case 'crawlGet':
					case 'crawlList':
					case 'crawlCancel':
					case 'batchScrapeGet':
					case 'batchScrapeCancel':
						result = await executeJob.call(this, i);
						break;
					case 'batchScrape':
						result = await executeBatchScrape.call(this, i);
						break;
					case 'scraperRun':
					case 'scraperList':
						result = await executeScraper.call(this, i);
						break;
					case 'unblock':
						result = await executeUnblock.call(this, i);
						break;
					case 'smartScrape':
						result = await executeSmartScrape.call(this, i);
						break;
					case 'screenshot':
						result = await executeScreenshot.call(this, i);
						break;
					case 'pdf':
						result = await executePdf.call(this, i);
						break;
					case 'search':
						result = await executeSearch.call(this, i);
						break;
					case 'mapUrls':
						result = await executeMap.call(this, i);
						break;
					case 'runFunction':
						result = await executeFunction.call(this, i);
						break;
					case 'exportContent':
						result = await executeExport.call(this, i);
						break;
					case 'performanceAudit':
						result = await executePerformance.call(this, i);
						break;
					case 'agentRun':
						result = await executeAgentRun.call(this, i);
						break;
					case 'crawl':
						result = await executeCrawl.call(this, i);
						break;
					default:
						throw new NodeOperationError(
							this.getNode(),
							`The operation "${operation}" is not supported`,
							{ itemIndex: i },
						);
				}

				returnData.push(...result);
			} catch (error) {
				// n8n's request helpers already throw a NodeApiError (with httpCode, without
				// statusCode); keep it as-is so the HTTP status isn't lost.
				const nodeError =
					error instanceof NodeApiError || error instanceof NodeOperationError
						? error
						: (error as { statusCode?: number }).statusCode !== undefined
							? new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: i })
							: new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });

				// Native helper errors do not yet know which input item failed.
				nodeError.context.itemIndex ??= i;

				if (this.continueOnFail()) {
					const json: IDataObject = { error: nodeError.message };
					if (nodeError.description) json.description = nodeError.description;
					if (nodeError instanceof NodeApiError && nodeError.httpCode) {
						json.httpCode = nodeError.httpCode;
					}
					returnData.push({ json, pairedItem: { item: i } });
					continue;
				}

				throw nodeError;
			}
		}

		return [returnData];
	}
}
