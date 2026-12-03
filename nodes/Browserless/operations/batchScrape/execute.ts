import type { IDataObject, IExecuteFunctions, INodeExecutionData } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { parseJsonArray, parseJsonObject, splitList } from '../../shared/utils';
import { submitJob } from '../jobs/execute';

export async function execute(
	this: IExecuteFunctions,
	index: number,
): Promise<INodeExecutionData[]> {
	const urls = parseJsonArray(this.getNode(), this.getNodeParameter('urls', index), 'URLs');
	if (!urls || !urls.every((url) => typeof url === 'string'))
		throw new NodeOperationError(this.getNode(), 'URLs must be a non-empty JSON array of strings', {
			itemIndex: index,
		});
	const fields = this.getNodeParameter('additionalFields', index, {}) as IDataObject;
	const body: IDataObject = { urls: urls as string[] };
	for (const key of [
		'formats',
		'ignoreInvalidURLs',
		'onlyMainContent',
		'waitFor',
		'timeout',
		'proxy',
	])
		if (fields[key] !== undefined) body[key] = fields[key];
	for (const key of ['includeTags', 'excludeTags']) {
		const list = splitList(fields[key]);
		if (list.length) body[key] = list;
	}
	const headers = parseJsonObject(this.getNode(), fields.headers, 'Headers');
	if (headers) body.headers = headers as IDataObject;
	if (fields.webhookUrl)
		body.webhook = {
			url: fields.webhookUrl,
			...(Array.isArray(fields.webhookEvents) && fields.webhookEvents.length
				? { events: fields.webhookEvents }
				: {}),
		};
	const result = await submitJob.call(
		this,
		index,
		'/batch-scrape',
		body,
		fields.profile ? { profile: fields.profile } : {},
	);

	return [{ json: result, pairedItem: { item: index } }];
}
