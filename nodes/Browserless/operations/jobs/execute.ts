import type { IDataObject, IExecuteFunctions, INodeExecutionData } from 'n8n-workflow';
import { NodeOperationError, sleep } from 'n8n-workflow';
import { browserlessApiRequest } from '../../shared/transport';
import { pollUntilTerminal, POLL_INTERVAL_MS } from '../agentRun/helpers';

const routes: Record<string, ['GET' | 'DELETE', string, boolean]> = {
	agentRunGet: ['GET', '/agent/run', true],
	agentRunList: ['GET', '/agent/run', false],
	agentRunCancel: ['DELETE', '/agent/run', true],
	crawlGet: ['GET', '/crawl', true],
	crawlList: ['GET', '/crawl', false],
	crawlCancel: ['DELETE', '/crawl', true],
	batchScrapeGet: ['GET', '/batch-scrape', true],
	batchScrapeCancel: ['DELETE', '/batch-scrape', true],
};

export async function submitJob(
	this: IExecuteFunctions,
	index: number,
	endpoint: string,
	body: object,
	qs: IDataObject = {},
): Promise<IDataObject> {
	const wait = this.getNodeParameter('waitForResult', index, false) as boolean;
	const maxWait = this.getNodeParameter('maxWait', index, 900000) as number;
	if (wait && (!Number.isFinite(maxWait) || maxWait < 1000))
		throw new NodeOperationError(this.getNode(), 'Max Wait must be at least 1000 milliseconds', {
			itemIndex: index,
		});
	const created = (await browserlessApiRequest.call(this, 'POST', endpoint, body, {
		qs,
	})) as IDataObject;
	if (!wait) return created;
	if (typeof created.id !== 'string' || !created.id)
		throw new NodeOperationError(this.getNode(), 'The API did not return a job ID', {
			itemIndex: index,
		});
	const { view, waitTimedOut } = await pollUntilTerminal({
		get: () =>
			browserlessApiRequest.call(
				this,
				'GET',
				`${endpoint}/${encodeURIComponent(String(created.id))}`,
			) as Promise<IDataObject & { status: string }>,
		deadlineAt: Date.now() + maxWait,
		intervalMs: POLL_INTERVAL_MS,
		now: Date.now,
		sleep,
		terminalStatuses: new Set(['completed', 'failed', 'cancelled']),
	});
	return { ...created, ...view, id: created.id, ...(waitTimedOut ? { waitTimedOut: true } : {}) };
}

export async function execute(
	this: IExecuteFunctions,
	index: number,
): Promise<INodeExecutionData[]> {
	const operation = this.getNodeParameter('operation', index) as string;
	const [method, route, needsId] = routes[operation];
	const id = needsId ? (this.getNodeParameter('jobId', index) as string).trim() : '';
	if (needsId && !id)
		throw new NodeOperationError(this.getNode(), 'Job ID is required', { itemIndex: index });
	const qs: IDataObject = {};
	if (!needsId) {
		const fields = this.getNodeParameter('additionalFields', index, {}) as IDataObject;
		for (const key of ['limit', 'cursor', 'status'])
			if (fields[key] !== undefined && fields[key] !== '') qs[key] = fields[key];
	} else if (method === 'GET' && route !== '/agent/run')
		qs.skip = this.getNodeParameter('skip', index, 0) as number;
	const response = await browserlessApiRequest.call(
		this,
		method,
		needsId ? `${route}/${encodeURIComponent(id)}` : route,
		{},
		{ qs },
	);
	return [{ json: response as IDataObject, pairedItem: { item: index } }];
}
