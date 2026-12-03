import type { IExecuteFunctions, INodeExecutionData } from 'n8n-workflow';
import { parseJsonObject, splitList } from '../../shared/utils';
import { submitJob } from '../jobs/execute';

export async function execute(
	this: IExecuteFunctions,
	index: number,
): Promise<INodeExecutionData[]> {
	const url = this.getNodeParameter('url', index) as string;
	const limit = this.getNodeParameter('limit', index, 50) as number;
	const additionalFields = this.getNodeParameter('additionalFields', index, {}) as Record<
		string,
		unknown
	>;

	const body: Record<string, unknown> = {
		url,
		limit,
	};

	if (additionalFields.allowExternalLinks) body.allowExternalLinks = true;
	if (additionalFields.allowSubdomains) body.allowSubdomains = true;
	if (additionalFields.maxDepth !== undefined) body.maxDepth = additionalFields.maxDepth;
	if (additionalFields.maxRetries !== undefined) body.maxRetries = additionalFields.maxRetries;
	if (additionalFields.delay !== undefined) body.delay = additionalFields.delay;
	if (additionalFields.sitemap) body.sitemap = additionalFields.sitemap;

	const includePaths = splitList(additionalFields.includePaths);
	if (includePaths.length > 0) body.includePaths = includePaths;
	const excludePaths = splitList(additionalFields.excludePaths);
	if (excludePaths.length > 0) body.excludePaths = excludePaths;

	// Build scrapeOptions
	const scrapeOptions: Record<string, unknown> = {};
	if (additionalFields.formats) scrapeOptions.formats = additionalFields.formats;
	if (additionalFields.scrapeOnlyMainContent !== undefined) {
		scrapeOptions.onlyMainContent = additionalFields.scrapeOnlyMainContent;
	}
	if (additionalFields.scrapeWaitFor) scrapeOptions.waitFor = additionalFields.scrapeWaitFor;
	if (additionalFields.scrapeTimeout) scrapeOptions.timeout = additionalFields.scrapeTimeout;

	if (additionalFields.scrapeProxy) scrapeOptions.proxy = additionalFields.scrapeProxy;
	const includeTags = splitList(additionalFields.scrapeIncludeTags);
	if (includeTags.length > 0) scrapeOptions.includeTags = includeTags;
	const excludeTags = splitList(additionalFields.scrapeExcludeTags);
	if (excludeTags.length > 0) scrapeOptions.excludeTags = excludeTags;
	const headers = parseJsonObject(this.getNode(), additionalFields.scrapeHeaders, 'Scrape Headers');
	if (headers) scrapeOptions.headers = headers;

	if (Object.keys(scrapeOptions).length > 0) body.scrapeOptions = scrapeOptions;

	// Webhook
	if (additionalFields.webhookUrl) {
		const webhook: Record<string, unknown> = {
			url: additionalFields.webhookUrl,
		};
		if (additionalFields.webhookEvents && (additionalFields.webhookEvents as string[]).length > 0) {
			webhook.events = additionalFields.webhookEvents;
		}
		body.webhook = webhook;
	}

	const result = await submitJob.call(
		this,
		index,
		'/crawl',
		body,
		additionalFields.profile ? { profile: additionalFields.profile as string } : {},
	);

	return [{ json: result, pairedItem: { item: index } }];
}
