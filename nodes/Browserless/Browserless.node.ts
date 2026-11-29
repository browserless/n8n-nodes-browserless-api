import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import { getUrlField, getWaitOptions } from './shared/descriptions';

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

// Operations that accept a URL parameter
const URL_OPERATIONS = [
	'smartScrape',
	'screenshot',
	'pdf',
	'mapUrls',
	'exportContent',
	'performanceAudit',
	'crawl',
];

// Browser-based operations that accept Puppeteer options (viewport, cookies, auth, waitFor, etc.)
const BROWSER_OPERATIONS = ['smartScrape', 'screenshot', 'pdf'];

export class Browserless implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Browserless',
		name: 'browserless',
		icon: { light: 'file:browserless.svg', dark: 'file:browserless.svg' },
		group: ['transform'],
		version: [1],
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
			// Keep v1's flat operation selector; resource grouping needs a versioned node migration.
			// eslint-disable-next-line @n8n/community-nodes/resource-operation-pattern
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				options: [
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
				],
				default: 'smartScrape',
			},

			// Shared URL field for operations that need it
			getUrlField(URL_OPERATIONS),

			// Shared wait/navigation options
			getWaitOptions(BROWSER_OPERATIONS),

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
